"""Copy the production product catalog (documents, index, stock counters) into the
staging Firestore database so staging tests run on real data. Read-only on production.
A backup of staging's current catalog is written to backend/data/backups first."""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.firestore_kv import FirestoreKV  # noqa: E402

PROJECT = "bubududuland"


def main() -> None:
    prod = FirestoreKV(project=PROJECT, database="(default)")
    stg = FirestoreKV(project=PROJECT, database="staging")

    stg_ids = stg.range("product_index", 2000)
    backup = {i: stg.get(f"product:{i}") for i in stg_ids}
    out = Path(__file__).resolve().parents[1] / "data" / "backups"
    out.mkdir(parents=True, exist_ok=True)
    path = out / f"staging-catalog-before-sync-{int(time.time())}.json"
    path.write_text(json.dumps({"index": stg_ids, "products": backup}, ensure_ascii=False, indent=1))
    print("staging backup:", path)

    ids = prod.range("product_index", 2000)
    docs = prod.mget([f"product:{i}" for i in ids])
    for i in stg_ids:
        if i not in ids:
            stg.list_remove("product_index", i)
    for pid, doc in reversed(list(zip(ids, docs))):
        if not doc:
            continue
        stg.set(f"product:{pid}", doc)
        stg.push_front("product_index", pid, 2000)
        tracked = [v["id"] for v in doc["variants"] if v.get("stock") is not None]
        counts = prod.counters([f"stock:{pid}:{vid}" for vid in tracked])
        for vid, c in zip(tracked, counts):
            stg.set_counter(f"stock:{pid}:{vid}", c or 0)
    print(f"copied {len(ids)} products to staging; index order:", stg.range("product_index", 3))


if __name__ == "__main__":
    main()
