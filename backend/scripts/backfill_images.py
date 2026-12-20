"""Create WebP renditions for every existing product photo and record them on the product.

Renditions are written next to the original in the same Cloud Storage bucket
(<name>.webp and <name>-600.webp); existing renditions are reused. Also stamps
``updated_at`` on products that have none (used for sitemap lastmod).

  KV_BACKEND=firestore FIRESTORE_DATABASE=staging GOOGLE_CLOUD_PROJECT=bubududuland \
    .venv/bin/python scripts/backfill_images.py [--apply]
"""

from __future__ import annotations

import sys
import time
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx  # noqa: E402
from google.cloud import storage  # noqa: E402

from app.images import renditions, store_meta  # noqa: E402
from app.kv import get_kv  # noqa: E402
from app.store import image_meta_key  # noqa: E402


def main(apply: bool) -> None:
    kv = get_kv()
    gcs = storage.Client()
    ids = kv.range("product_index", 2000)
    docs = [d for d in kv.mget([f"product:{i}" for i in ids]) if d]
    urls = list(dict.fromkeys(u for d in docs for u in d.get("images", [])))
    print(f"{len(docs)} products, {len(urls)} distinct photos")
    metas: dict[str, dict] = {}
    for n, url in enumerate(urls, 1):
        cached = kv.get(image_meta_key(url))
        if cached:
            metas[url] = cached
            continue
        parsed = urlparse(url)
        if parsed.netloc != "storage.googleapis.com" or url.lower().endswith(".gif"):
            print("  skip (not in Cloud Storage):", url)
            continue
        bucket_name, _, path = parsed.path.lstrip("/").partition("/")
        stem = path.rsplit(".", 1)[0]
        if not apply:
            metas[url] = {"planned": True}
            continue
        data = httpx.get(url, timeout=60).content
        files, (w, h) = renditions(data)
        bucket = gcs.bucket(bucket_name)
        meta = {"w": w, "h": h}
        for name, blob_bytes in files.items():
            target = f"{stem}.webp" if name == "webp" else f"{stem}-600.webp"
            blob = bucket.blob(target)
            if not blob.exists():
                blob.cache_control = "public, max-age=31536000, immutable"
                blob.upload_from_string(blob_bytes, content_type="image/webp")
            meta[name] = f"https://storage.googleapis.com/{bucket_name}/{target}"
        store_meta(url, meta)
        metas[url] = meta
        print(f"  [{n}/{len(urls)}] {path} -> {w}x{h}")
    if not apply:
        print(f"Dry run: {sum(1 for m in metas.values() if m.get('planned'))} photos need renditions. Use --apply.")
        return
    now = int(time.time())
    for doc in docs:
        doc["image_meta"] = {u: metas[u] for u in doc.get("images", []) if u in metas}
        doc.setdefault("updated_at", None)
        if not doc["updated_at"]:
            doc["updated_at"] = now
        kv.set(f"product:{doc['id']}", doc)
    print(f"Updated {len(docs)} product documents.")


if __name__ == "__main__":
    main("--apply" in sys.argv)
