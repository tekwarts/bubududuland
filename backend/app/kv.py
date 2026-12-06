"""Tiny key-value layer so the shop runs both locally and on Vercel.

- ``RedisKV``: Upstash Redis over its REST API (used when UPSTASH_REDIS_REST_URL/TOKEN
  or the Vercel-injected KV_REST_API_URL/TOKEN are set). Required on Vercel, whose
  filesystem is read-only and not shared between function instances.
- ``FileKV``: JSON files under DATA_DIR for local development and tests.
"""

from __future__ import annotations

import json
import os
import re
import tempfile
import threading
from functools import lru_cache
from pathlib import Path
from typing import Any

import httpx

from app.config import get_settings

KEY_PREFIX = "bubududu:"


class StorageNotConfigured(RuntimeError):
    pass


class FileKV:
    def __init__(self, root: Path):
        self.root = root
        self._lock = threading.RLock()

    def _path(self, key: str) -> Path:
        safe = re.sub(r"[^A-Za-z0-9_.-]", "_", key)
        return self.root / f"{safe}.json"

    def get(self, key: str) -> Any | None:
        path = self._path(key)
        with self._lock:
            if not path.exists():
                return None
            return json.loads(path.read_text(encoding="utf-8"))

    def set(self, key: str, value: Any, *, nx: bool = False) -> bool:
        path = self._path(key)
        with self._lock:
            if nx and path.exists():
                return False
            self.root.mkdir(parents=True, exist_ok=True)
            fd, tmp = tempfile.mkstemp(dir=self.root, prefix=".kv-", suffix=".json")
            try:
                with os.fdopen(fd, "w", encoding="utf-8") as fh:
                    json.dump(value, fh, ensure_ascii=False, indent=2)
                os.replace(tmp, path)
            except BaseException:
                Path(tmp).unlink(missing_ok=True)
                raise
            return True

    def push_front(self, key: str, value: str, max_len: int) -> None:
        with self._lock:
            items = self.get(key) or []
            items = [value, *[i for i in items if i != value]][:max_len]
            self.set(key, items)

    def range(self, key: str, count: int) -> list[str]:
        return (self.get(key) or [])[:count]


class RedisKV:
    """Minimal Upstash REST client (https://upstash.com/docs/redis/features/restapi)."""

    def __init__(self, url: str, token: str):
        self.url = url.rstrip("/")
        self.headers = {"Authorization": f"Bearer {token}"}
        self.client = httpx.Client(timeout=5.0)

    def _cmd(self, *args: Any) -> Any:
        res = self.client.post(self.url, headers=self.headers, json=[str(a) for a in args])
        data = res.json()
        if res.status_code != 200 or "error" in data:
            raise RuntimeError(f"Upstash error: {data.get('error', res.status_code)}")
        return data.get("result")

    def get(self, key: str) -> Any | None:
        raw = self._cmd("GET", KEY_PREFIX + key)
        return None if raw is None else json.loads(raw)

    def set(self, key: str, value: Any, *, nx: bool = False) -> bool:
        args = ["SET", KEY_PREFIX + key, json.dumps(value, ensure_ascii=False)]
        if nx:
            args.append("NX")
        return self._cmd(*args) == "OK"

    def push_front(self, key: str, value: str, max_len: int) -> None:
        full = KEY_PREFIX + key
        self._cmd("LREM", full, 0, value)
        self._cmd("LPUSH", full, value)
        self._cmd("LTRIM", full, 0, max_len - 1)

    def range(self, key: str, count: int) -> list[str]:
        return self._cmd("LRANGE", KEY_PREFIX + key, 0, count - 1) or []


def _redis_credentials() -> tuple[str, str] | None:
    url = os.environ.get("UPSTASH_REDIS_REST_URL") or os.environ.get("KV_REST_API_URL")
    token = os.environ.get("UPSTASH_REDIS_REST_TOKEN") or os.environ.get("KV_REST_API_TOKEN")
    return (url, token) if url and token else None


@lru_cache
def get_kv() -> FileKV | RedisKV:
    creds = _redis_credentials()
    if creds:
        return RedisKV(*creds)
    if os.environ.get("VERCEL"):
        raise StorageNotConfigured(
            "No database configured. Connect Upstash Redis to this Vercel project "
            "(vercel install upstash) so products and orders can be saved."
        )
    return FileKV(Path(get_settings().data_dir))
