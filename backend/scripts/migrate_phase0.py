"""Phase 0 data fixes, run against one Firestore database.

- Pair variants: link them to their two singles (``pair_of``) and price them at
  (single + single) × 0.8. Multi-box blind-box packs and 4-piece sets are left alone.
- rating -> None, reviews_count -> 0 (there are no real website reviews yet).
- Remove the hard-coded "Bestseller" / "Fan Favorite" badges.

Usage (from backend/):
  KV_BACKEND=firestore FIRESTORE_DATABASE=staging GOOGLE_CLOUD_PROJECT=bubududuland \
    .venv/bin/python scripts/migrate_phase0.py            # dry run: prints the changes
  ... scripts/migrate_phase0.py --apply                  # writes them (backup saved first)
"""

from __future__ import annotations

import json
import os
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.kv import get_kv  # noqa: E402
from app.pricing import PAIR_DISCOUNT  # noqa: E402

DROP_BADGES = {"Bestseller", "Fan Favorite"}
COMBO = re.compile(r"pair|\+|set\b|set:|\(\d\)|box|case|base", re.I)


def price(product: dict, v: dict) -> int:
    return v.get("price_cents") or product["price_cents"]


def find_pair_parts(product: dict, v: dict) -> list[dict] | None:
    label = v["label"]
    low = label.lower()
    if re.search(r"box|case|base|set|\(4\)", low):
        return None
    is_pair = "pair" in low or (" + " in label)
    if not is_pair:
        return None
    singles = [s for s in product["variants"] if s is not v and not COMBO.search(s["label"])]
    if " + " in label and not low.startswith("pair"):
        parts = [p.strip().lower() for p in label.split("+")]
        found = [s for s in singles if s["label"].lower() in parts]
    else:
        prefix = re.sub(r"pair:?|\(2\)", "", low).strip()
        if not prefix or "dudu + bubu" in prefix:
            found = singles if len(singles) == 2 else []
        else:
            found = [s for s in singles if prefix in s["label"].lower()]
    if len(found) != 2:
        return None
    names = " ".join(s["label"].lower() for s in found)
    if "dudu" not in names or "bubu" not in names:
        return None
    return found


def main(apply: bool) -> None:
    kv = get_kv()
    ids = kv.range("product_index", 2000)
    docs = [d for d in kv.mget([f"product:{i}" for i in ids]) if d]
    db = os.environ.get("FIRESTORE_DATABASE", "local")
    print(f"Database: {db} · {len(docs)} products\n")
    rows, changed = [], []
    for doc in docs:
        before = json.dumps(doc, sort_keys=True)
        for v in doc["variants"]:
            parts = find_pair_parts(doc, v)
            if not parts:
                continue
            a, b = price(doc, parts[0]), price(doc, parts[1])
            new = round((a + b) * PAIR_DISCOUNT)
            rows.append((doc["name"], v["label"], parts[0]["label"], a, parts[1]["label"], b, price(doc, v), new))
            v["pair_of"] = [parts[0]["id"], parts[1]["id"]]
            v["price_override"] = False
            v["price_cents"] = new
        doc["rating"] = None
        doc["reviews_count"] = 0
        if doc.get("badge") in DROP_BADGES:
            print(f"  badge removed: {doc['name']} ({doc['badge']})")
            doc["badge"] = None
        if json.dumps(doc, sort_keys=True) != before:
            doc["version"] = int(doc.get("version", 1)) + 1
            changed.append(doc)

    print("\n| Product | Pair variant | Singles | Old | New |\n|---|---|---|---|---|")
    for n, lbl, la, a, lb, b, old, new in rows:
        flag = "" if old != new else " (unchanged)"
        print(f"| {n} | {lbl} | {la} ${a/100:.2f} + {lb} ${b/100:.2f} | ${old/100:.2f} | ${new/100:.2f}{flag} |")
    local = [d["name"] for d in docs if d.get("prices")]
    print(f"\nProducts with exact local prices (scale with the variant price): {local or 'none'}")
    print(f"{len(changed)} product documents to update.")

    if not apply:
        print("\nDry run only. Re-run with --apply to write.")
        return
    backup_dir = Path(__file__).resolve().parents[1] / "data" / "backups"
    backup_dir.mkdir(parents=True, exist_ok=True)
    backup = backup_dir / f"products-{db}-{int(time.time())}.json"
    originals = {d["id"]: d for d in kv.mget([f"product:{i}" for i in ids]) if d}
    backup.write_text(json.dumps(originals, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Backup written: {backup}")
    for doc in changed:
        kv.set(f"product:{doc['id']}", doc)
    print("Applied.")


if __name__ == "__main__":
    main("--apply" in sys.argv)
