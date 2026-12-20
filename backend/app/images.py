"""WebP renditions of product photos.

Every uploaded photo gets two WebP copies next to the original: full size (max
1600 px) and a 600 px one for product cards. Their URLs and the pixel size are
stored under ``imgmeta:<sha1(url)>`` and copied into the product document when
the product is saved, so pages can emit <picture> + srcset + width/height.
"""

from __future__ import annotations

import io

from PIL import Image, ImageOps

from app.kv import get_kv
from app.store import image_meta_key

FULL_MAX = 1600
CARD_MAX = 600


def _webp(img: Image.Image, max_side: int) -> bytes:
    copy = img.copy()
    copy.thumbnail((max_side, max_side), Image.LANCZOS)
    out = io.BytesIO()
    copy.save(out, "WEBP", quality=82, method=6)
    return out.getvalue()


def renditions(data: bytes) -> tuple[dict[str, bytes], tuple[int, int]]:
    """{"webp": bytes, "webp_600": bytes} and the full rendition's size."""
    img = ImageOps.exif_transpose(Image.open(io.BytesIO(data)))
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGBA" if "A" in img.getbands() else "RGB")
    full = img.copy()
    full.thumbnail((FULL_MAX, FULL_MAX), Image.LANCZOS)
    return {"webp": _webp(img, FULL_MAX), "webp_600": _webp(img, CARD_MAX)}, full.size


def store_meta(url: str, meta: dict) -> None:
    get_kv().set(image_meta_key(url), meta)


def build_and_upload(url: str, data: bytes, upload) -> dict:
    """Make renditions for ``url`` and upload them with ``upload(suffix, bytes) -> url``."""
    files, (w, h) = renditions(data)
    meta = {"w": w, "h": h}
    for name, blob in files.items():
        suffix = ".webp" if name == "webp" else "-600.webp"
        meta[name] = upload(suffix, blob)
    store_meta(url, meta)
    return meta
