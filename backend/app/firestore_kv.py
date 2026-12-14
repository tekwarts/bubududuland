"""Google Cloud Firestore backend for the KV layer (used on Cloud Run).

Same interface as ``FileKV`` / ``RedisKV`` in ``app.kv``:

- values: collection ``kv``, one document per key, the JSON value in field ``j``
- lists (product index, orders index): a ``kv`` document holding ``items: [...]``,
  updated inside transactions so concurrent pushes never lose entries
- counters (stock, login limiter): collection ``counters`` with ``n`` and an
  optional ``exp`` epoch; ``incr`` runs in a transaction, so it is atomic

Authentication uses the Cloud Run service account (Application Default
Credentials). ``FIRESTORE_DATABASE`` selects a named database (e.g. "staging").
"""

from __future__ import annotations

import json
import time
from typing import Any

from google.api_core.exceptions import AlreadyExists
from google.cloud import firestore

VALUES = "kv"
COUNTERS = "counters"


def _doc_id(key: str) -> str:
    # Firestore ids can't contain "/" and can't be "." or "..".
    return key.replace("/", "%2F")


class FirestoreKV:
    def __init__(self, project: str | None = None, database: str | None = None, client=None):
        self.db = client or firestore.Client(project=project, database=database or "(default)")

    def _ref(self, key: str):
        return self.db.collection(VALUES).document(_doc_id(key))

    def _cref(self, key: str):
        return self.db.collection(COUNTERS).document(_doc_id(key))

    # ---------- values ----------
    def get(self, key: str) -> Any | None:
        snap = self._ref(key).get()
        if not snap.exists:
            return None
        data = snap.to_dict() or {}
        if "items" in data:
            return data["items"]
        return json.loads(data["j"]) if "j" in data else None

    def set(self, key: str, value: Any, *, nx: bool = False) -> bool:
        doc = {"j": json.dumps(value, ensure_ascii=False)}
        if nx:
            try:
                self._ref(key).create(doc)
            except AlreadyExists:
                return False
            return True
        self._ref(key).set(doc)
        return True

    def mget(self, keys: list[str]) -> list[Any | None]:
        if not keys:
            return []
        refs = [self._ref(k) for k in keys]
        found: dict[str, Any] = {}
        for snap in self.db.get_all(refs):
            if snap.exists:
                data = snap.to_dict() or {}
                found[snap.id] = json.loads(data["j"]) if "j" in data else data.get("items")
        return [found.get(_doc_id(k)) for k in keys]

    def delete(self, key: str) -> None:
        self._ref(key).delete()

    # ---------- lists ----------
    def _update_list(self, key: str, fn) -> None:
        ref = self._ref(key)
        transaction = self.db.transaction()

        @firestore.transactional
        def run(tx):
            snap = ref.get(transaction=tx)
            items = (snap.to_dict() or {}).get("items", []) if snap.exists else []
            tx.set(ref, {"items": fn(items)})

        run(transaction)

    def push_front(self, key: str, value: str, max_len: int) -> None:
        self._update_list(key, lambda items: [value, *[i for i in items if i != value]][:max_len])

    def list_remove(self, key: str, value: str) -> None:
        self._update_list(key, lambda items: [i for i in items if i != value])

    def range(self, key: str, count: int) -> list[str]:
        snap = self._ref(key).get()
        return ((snap.to_dict() or {}).get("items", []) if snap.exists else [])[:count]

    # ---------- counters ----------
    @staticmethod
    def _live(data: dict | None) -> int | None:
        if not data:
            return None
        exp = data.get("exp")
        if exp and exp < time.time():
            return None
        return int(data.get("n", 0))

    def counters(self, keys: list[str]) -> list[int | None]:
        if not keys:
            return []
        found = {s.id: self._live(s.to_dict()) for s in self.db.get_all([self._cref(k) for k in keys]) if s.exists}
        return [found.get(_doc_id(k)) for k in keys]

    def set_counter(self, key: str, value: int) -> None:
        self._cref(key).set({"n": int(value), "exp": None})

    def incr(self, key: str, delta: int = 1, ttl_seconds: int | None = None) -> int:
        ref = self._cref(key)
        transaction = self.db.transaction()

        @firestore.transactional
        def run(tx) -> int:
            snap = ref.get(transaction=tx)
            data = snap.to_dict() if snap.exists else None
            current = self._live(data)
            exp = data.get("exp") if data and current is not None else None
            if current is None and ttl_seconds:
                exp = time.time() + ttl_seconds
            value = (current or 0) + delta
            tx.set(ref, {"n": value, "exp": exp})
            return value

        return run(transaction)
