from typing import Literal
from pydantic import BaseModel, Field


class ProductVariant(BaseModel):
    id: str
    label: str
    color_hex: str
    in_stock: bool = True


class Product(BaseModel):
    id: str
    slug: str
    name: str
    subtitle: str
    description: str
    category: str
    mood: Literal["Cozy", "Playful", "Adventure", "Sweet", "Breezy"]
    land: Literal[
        "Cuddle Meadow",
        "Piggyback Plaza",
        "Paper Plane Skyport",
        "Starlight Heart Pier",
        "Scooter Boardwalk",
    ]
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
    ]
    badge: str | None = None
    rating: float = 4.9
    reviews_count: int = 128
    variants: list[ProductVariant]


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
    mode: Literal["stripe", "demo"]
    customer_email: str | None = None
    gift_note: str = ""
    subtotal_cents: int
    discount_cents: int
    shipping_cents: int
    total_cents: int
    items: list[CheckoutLineSummary]
