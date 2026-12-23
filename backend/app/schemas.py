from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.currencies import LOCAL_PRICE_CURRENCIES
from app.shipping import ShippingAddress

MAX_IMAGES = 8


class ProductVariant(BaseModel):
    id: str
    label: str
    color_hex: str
    in_stock: bool = True
    # None = stock not tracked (always available while in_stock). Otherwise the
    # live count, kept in an atomic counter and reduced when an order is paid.
    stock: int | None = None
    # Optional per-variant USD price (e.g. single box vs. full set). None = product price.
    price_cents: int | None = None
    # Optional photo of this variant; shown when the shopper picks it.
    image_url: str | None = None
    # Pair/set variants: the single variants it bundles. Priced by the pair rule
    # (sum of singles × 0.8) unless ``price_override`` is set.
    pair_of: list[str] = Field(default_factory=list)
    price_override: bool = False
    sku: str | None = None


class ProductDetails(BaseModel):
    """Structured "about this item" facts shown on the product page."""

    materials: str = Field(default="", max_length=300)
    dimensions: str = Field(default="", max_length=200)
    care: str = Field(default="", max_length=300)


def _clean_local_prices(value: dict[str, int] | None) -> dict[str, int]:
    out: dict[str, int] = {}
    for code, amount in (value or {}).items():
        code = str(code).strip().upper()
        if code not in LOCAL_PRICE_CURRENCIES:
            raise ValueError(f"Local prices are supported for {', '.join(LOCAL_PRICE_CURRENCIES)} only.")
        if amount is None:
            continue
        amount = int(amount)
        if not 1 <= amount <= 100_000_000:
            raise ValueError(f"{code} price is out of range.")
        out[code] = amount
    return out


class ProductTranslation(BaseModel):
    """Optional localized copy for a product (keyed by language code, e.g. "zh")."""

    name: str = Field(default="", max_length=140)
    subtitle: str = Field(default="", max_length=200)
    description: str = Field(default="", max_length=2000)


Mood = Literal["Cozy", "Playful", "Adventure", "Sweet", "Breezy"]
Land = Literal[
    "Cuddle Meadow",
    "Piggyback Plaza",
    "Paper Plane Skyport",
    "Starlight Heart Pier",
    "Scooter Boardwalk",
]


class Product(BaseModel):
    id: str
    slug: str
    name: str
    subtitle: str
    description: str
    category: str
    mood: Mood
    land: Land
    price_cents: int
    compare_at_cents: int | None = None
    # Exact local prices, e.g. {"EUR": 1790, "JPY": 2800}, in Stripe's smallest unit.
    prices: dict[str, int] = Field(default_factory=dict)
    # Cover image (always images[0]); kept for older clients and seed data.
    image_url: str
    images: list[str] = Field(default_factory=list)
    mockup_type: Literal[
        "pillow",
        "pin",
        "tote",
        "mug",
        "sticker",
        "hoodie",
        "keychain",
        "deskmat",
        "giftbox",
        "snowglobe",
        "bottle",
        "notebook",
        "blanket",
        "cap",
        "lamp",
        "passport",
        "backpack",
        "windbreaker",
        "bell",
        "postcard",
        "photo",
    ]
    badge: str | None = None
    # Only real website reviews count. None = no reviews yet (nothing is shown).
    rating: float | None = None
    reviews_count: int = 0
    variants: list[ProductVariant]
    translations: dict[str, ProductTranslation] = Field(default_factory=dict)
    details: ProductDetails = Field(default_factory=ProductDetails)
    active: bool = True
    version: int = 1
    # Per-photo alt text by language: {image_url: {"en": "...", "de": "..."}}.
    image_alts: dict[str, dict[str, str]] = Field(default_factory=dict)
    # Server-made renditions: {image_url: {"webp": url, "webp_600": url, "w": 1200, "h": 1200}}.
    image_meta: dict[str, dict] = Field(default_factory=dict)
    seo_title: str = ""
    seo_description: str = ""
    updated_at: int | None = None

    @model_validator(mode="after")
    def _sync_cover(self):
        if not self.images:
            self.images = [self.image_url]
        self.image_url = self.images[0]
        return self


class ProductVariantInput(BaseModel):
    id: str | None = Field(default=None, max_length=64)
    label: str = Field(min_length=1, max_length=80)
    color_hex: str = Field(default="#FFE5EC", pattern=r"^#[0-9A-Fa-f]{6}$")
    in_stock: bool = True
    stock: int | None = Field(default=None, ge=0, le=1_000_000)
    # The stock count the admin's form loaded. When given, the server applies the
    # admin's change as a delta (stock - stock_base) so sales made while the form
    # was open are not lost. Omit to set the count absolutely.
    stock_base: int | None = Field(default=None, ge=0, le=1_000_000)
    price_cents: int | None = Field(default=None, ge=50, le=1_000_000)
    image_url: str | None = Field(default=None, max_length=500)
    pair_of: list[str] = Field(default_factory=list, max_length=4)
    price_override: bool = False
    sku: str | None = Field(default=None, max_length=64)


class ProductInput(BaseModel):
    """Payload the admin page sends to create or update a product."""

    name: str = Field(min_length=1, max_length=140)
    slug: str | None = Field(default=None, max_length=80)
    subtitle: str = Field(default="", max_length=200)
    description: str = Field(default="", max_length=2000)
    category: str = Field(min_length=1, max_length=40)
    mood: Mood
    land: Land
    price_cents: int = Field(ge=50, le=1_000_000)
    compare_at_cents: int | None = Field(default=None, ge=0, le=1_000_000)
    prices: dict[str, int] = Field(default_factory=dict)
    images: list[str] = Field(default_factory=list, max_length=MAX_IMAGES)
    image_url: str | None = Field(default=None, max_length=500)  # legacy single image
    mockup_type: str = "photo"
    badge: str | None = Field(default=None, max_length=40)
    rating: float | None = Field(default=None, ge=0, le=5)
    reviews_count: int = Field(default=0, ge=0)
    variants: list[ProductVariantInput] = Field(min_length=1, max_length=12)
    translations: dict[str, ProductTranslation] = Field(default_factory=dict)
    details: ProductDetails = Field(default_factory=ProductDetails)
    active: bool = True
    image_alts: dict[str, dict[str, str]] = Field(default_factory=dict)
    seo_title: str = Field(default="", max_length=70)
    seo_description: str = Field(default="", max_length=170)
    # Optimistic concurrency: the version the admin started editing. A mismatch
    # means someone else saved in the meantime and the update is rejected (409).
    expected_version: int | None = None

    @field_validator("prices", mode="before")
    @classmethod
    def _validate_prices(cls, value):
        return _clean_local_prices(value)

    @field_validator("images")
    @classmethod
    def _validate_images(cls, value: list[str]) -> list[str]:
        cleaned = [v.strip() for v in value if v and v.strip()]
        if any(len(v) > 500 for v in cleaned):
            raise ValueError("Image URL is too long.")
        return list(dict.fromkeys(cleaned))

    @model_validator(mode="after")
    def _require_image(self):
        if not self.images and self.image_url:
            self.images = [self.image_url.strip()]
        if not self.images:
            raise ValueError("At least one product image is required.")
        self.image_url = self.images[0]
        return self


class CartItemInput(BaseModel):
    product_id: str
    variant_id: str
    quantity: int = Field(ge=1, le=20)


class CheckoutSessionRequest(BaseModel):
    items: list[CartItemInput] = Field(min_length=1)
    gift_note: str = Field(default="", max_length=250)
    promo_code: str = Field(default="", max_length=32)
    customer_email: str | None = None
    # Checked against our shipping rules before payment. Required (see create_checkout_session).
    shipping_address: ShippingAddress | None = None
    # The shopper's display currency. Charged exactly if every item has a local price.
    currency: str = Field(default="USD", max_length=3)


class CheckoutLineSummary(BaseModel):
    """Amounts are in the order's charge currency (smallest unit)."""

    product_id: str
    variant_id: str = ""
    name: str
    variant_label: str
    quantity: int
    unit_price_cents: int
    line_total_cents: int
    image_url: str


class CheckoutSessionResponse(BaseModel):
    session_id: str
    checkout_url: str
    mode: Literal["stripe", "demo"]
    subtotal_cents: int
    discount_cents: int
    shipping_cents: int
    total_cents: int
    currency: str = "usd"


class OrderSessionDetails(BaseModel):
    session_id: str
    status: str
    created_at: int | None = None
    promo_code: str = ""
    mode: Literal["stripe", "demo"]
    customer_email: str | None = None
    # Signed-in shopper who placed the order (None for guest checkouts).
    user_id: str | None = None
    # From Stripe Checkout: {"name": ..., "address": {line1, line2, city, state, postal_code, country}}
    shipping: dict | None = None
    gift_note: str = ""
    subtotal_cents: int
    discount_cents: int
    shipping_cents: int
    total_cents: int
    currency: str = "usd"
    items: list[CheckoutLineSummary]
