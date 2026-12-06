from typing import Literal
from pydantic import BaseModel, Field


class ProductVariant(BaseModel):
    id: str
    label: str
    color_hex: str
    in_stock: bool = True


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
    image_url: str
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
    rating: float = 4.9
    reviews_count: int = 128
    variants: list[ProductVariant]
    translations: dict[str, ProductTranslation] = Field(default_factory=dict)
    active: bool = True


class ProductVariantInput(BaseModel):
    id: str | None = Field(default=None, max_length=64)
    label: str = Field(min_length=1, max_length=80)
    color_hex: str = Field(default="#FFE5EC", pattern=r"^#[0-9A-Fa-f]{6}$")
    in_stock: bool = True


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
    image_url: str = Field(min_length=1, max_length=500)
    mockup_type: str = "photo"
    badge: str | None = Field(default=None, max_length=40)
    rating: float = Field(default=5.0, ge=0, le=5)
    reviews_count: int = Field(default=0, ge=0)
    variants: list[ProductVariantInput] = Field(min_length=1, max_length=12)
    translations: dict[str, ProductTranslation] = Field(default_factory=dict)
    active: bool = True


class CartItemInput(BaseModel):
    product_id: str
    variant_id: str
    quantity: int = Field(ge=1, le=20)


class CheckoutSessionRequest(BaseModel):
    items: list[CartItemInput] = Field(min_length=1)
    gift_note: str = Field(default="", max_length=250)
    promo_code: str = Field(default="", max_length=32)
    customer_email: str | None = None


class CheckoutLineSummary(BaseModel):
    product_id: str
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
    gift_note: str = ""
    subtotal_cents: int
    discount_cents: int
    shipping_cents: int
    total_cents: int
    items: list[CheckoutLineSummary]
