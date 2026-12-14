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
import time
from functools import lru_cache
from pathlib import Path
from typing import Any

import httpx

from app.config import get_settings, is_hosted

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

    def mget(self, keys: list[str]) -> list[Any | None]:
        with self._lock:
            return [self.get(k) for k in keys]

    def delete(self, key: str) -> None:
        with self._lock:
            self._path(key).unlink(missing_ok=True)

    def list_remove(self, key: str, value: str) -> None:
        with self._lock:
            items = self.get(key) or []
            self.set(key, [i for i in items if i != value])

    # Counters are stored as {"n": int, "exp": epoch|None} so TTLs work locally too.
    def _counter(self, key: str) -> int | None:
        raw = self.get(key)
        if raw is None:
            return None
        if isinstance(raw, dict):
            if raw.get("exp") and raw["exp"] < time.time():
                return None
            return int(raw.get("n", 0))
        return int(raw)

    def counters(self, keys: list[str]) -> list[int | None]:
        with self._lock:
            return [self._counter(k) for k in keys]

    def set_counter(self, key: str, value: int) -> None:
        self.set(key, {"n": int(value), "exp": None})

    def incr(self, key: str, delta: int = 1, ttl_seconds: int | None = None) -> int:
        with self._lock:
            current = self._counter(key)
            raw = self.get(key)
            exp = raw.get("exp") if isinstance(raw, dict) and current is not None else None
            if current is None and ttl_seconds:
                exp = time.time() + ttl_seconds
            value = (current or 0) + delta
            self.set(key, {"n": value, "exp": exp})
            return value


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

    def mget(self, keys: list[str]) -> list[Any | None]:
        if not keys:
            return []
        raw = self._cmd("MGET", *[KEY_PREFIX + k for k in keys]) or []
        return [None if r is None else json.loads(r) for r in raw]

    def delete(self, key: str) -> None:
        self._cmd("DEL", KEY_PREFIX + key)

    def list_remove(self, key: str, value: str) -> None:
        self._cmd("LREM", KEY_PREFIX + key, 0, value)

    def counters(self, keys: list[str]) -> list[int | None]:
        if not keys:
            return []
        raw = self._cmd("MGET", *[KEY_PREFIX + k for k in keys]) or []
        return [None if r is None else int(r) for r in raw]

    def set_counter(self, key: str, value: int) -> None:
        self._cmd("SET", KEY_PREFIX + key, int(value))

    def incr(self, key: str, delta: int = 1, ttl_seconds: int | None = None) -> int:
        """Atomic INCRBY; the TTL is set only when the counter is created."""
        full = KEY_PREFIX + key
        value = int(self._cmd("INCRBY", full, delta))
        if ttl_seconds and value == delta:
            self._cmd("EXPIRE", full, ttl_seconds)
        return value


def _redis_credentials() -> tuple[str, str] | None:
    url = os.environ.get("UPSTASH_REDIS_REST_URL") or os.environ.get("KV_REST_API_URL")
    token = os.environ.get("UPSTASH_REDIS_REST_TOKEN") or os.environ.get("KV_REST_API_TOKEN")
    return (url, token) if url and token else None


@lru_cache
def get_kv():
    settings = get_settings()
    if settings.kv_backend == "firestore":
        from app.firestore_kv import FirestoreKV

        return FirestoreKV(database=settings.firestore_database)
    creds = _redis_credentials()
    if creds:
        return RedisKV(*creds)
    if is_hosted():
        raise StorageNotConfigured(
            "No database configured. Connect Upstash Redis to this Vercel project "
            "(vercel install upstash) so products and orders can be saved."
        )
    return FileKV(Path(get_settings().data_dir))
