from app.schemas import Product, ProductVariant

PRODUCTS: list[Product] = [
    # --- ZONE 1: CUDDLE MEADOW (5 items) ---
    Product(
        id="prod_cuddle_pillow",
        slug="cuddle-plush-pillow",
        name="Cuddle Meadow Mochi Plush Pillow",
        subtitle="Official Cuddle Meadow Park Souvenir • 16-inch cloud velour",
        description=(
            "Picked up right at the Cuddle Meadow Nap Pavilion! Ultra-soft mochi-stuffed "
            "souvenir pillow with embroidered Bubu & Dudu cheeks and a woven Park Crest tag."
        ),
        category="Plushies",
        mood="Cozy",
        land="Cuddle Meadow",
        price_cents=3400,
        compare_at_cents=4200,
        image_url="/images/cuddle-pile.png",
        mockup_type="pillow",
        badge="Park Bestseller",
        rating=4.9,
        reviews_count=342,
        variants=[
            ProductVariant(id="var_cloud_white", label="Cloud Cream (16 in)", color_hex="#FAF6F0"),
            ProductVariant(id="var_sky_blue", label="Meadow Mat Blue (16 in)", color_hex="#8ECAE6"),
        ],
    ),
    Product(
        id="prod_cuddle_stickers",
        slug="cuddle-sticker-pack",
        name="Park Passport Vinyl Sticker Sheet",
        subtitle="6 waterproof die-cut travel stickers for bottles & luggage",
        description=(
            "Decorate your travel journal, laptop, or water bottle with official stamps "
            "from Cuddle Meadow and across Bubu & Dudu Land."
        ),
        category="Stationery",
        mood="Cozy",
        land="Cuddle Meadow",
        price_cents=900,
        image_url="/images/cuddle-pile.png",
        mockup_type="sticker",
        rating=4.9,
        reviews_count=418,
        variants=[
            ProductVariant(id="var_matte_finish", label="Matte Travel Pack", color_hex="#F7D1CD"),
            ProductVariant(id="var_holo_finish", label="Holographic Foil Pack", color_hex="#CDEAC0"),
        ],
    ),
    Product(
        id="prod_cuddle_blanket",
        slug="cuddle-fleece-blanket",
        name="Nap Pavilion Sherpa Throw Blanket",
        subtitle="50×60 in plush sherpa fleece with woven Bubu & Dudu patch",
        description=(
            "Wrap up together after a long day exploring Bubu & Dudu Land. Double-sided "
            "pastel micro-mink and fluffy sherpa fleece."
        ),
        category="Home & Desk",
        mood="Cozy",
        land="Cuddle Meadow",
        price_cents=4200,
        compare_at_cents=4900,
        image_url="/images/cuddle-pile.png",
        mockup_type="blanket",
        badge="Cozy Pick",
        rating=4.9,
        reviews_count=174,
        variants=[
            ProductVariant(id="var_blush_fleece", label="Bubu Blush Pink", color_hex="#F9BEC7"),
            ProductVariant(id="var_oat_fleece", label="Dudu Oat Cream", color_hex="#F3ECE1"),
        ],
    ),
    Product(
        id="prod_cuddle_lamp",
        slug="cuddle-night-lamp",
        name="Cuddle Meadow Silicone Night Light",
        subtitle="USB-C rechargeable • 3-step warm dimmable glow",
        description=(
            "Squishy BPA-free silicone bedside lamp that casts a warm honey glow for "
            "bedtime reading and cozy movie nights."
        ),
        category="Home & Desk",
        mood="Cozy",
        land="Cuddle Meadow",
        price_cents=2600,
        image_url="/images/cuddle-pile.png",
        mockup_type="lamp",
        rating=4.8,
        reviews_count=139,
        variants=[
            ProductVariant(id="var_warm_ivory", label="Warm Ivory", color_hex="#FFF8E7"),
            ProductVariant(id="var_peach_glow", label="Soft Peach", color_hex="#FFD6BA"),
        ],
    ),
    Product(
        id="prod_cuddle_notebook",
        slug="cuddle-memory-journal",
        name="Cuddle Meadow Hardcover Memory Journal",
        subtitle="160 dotted cream pages • Lay-flat linen binding",
        description=(
            "Capture your Bubu & Dudu Land itinerary, Polaroids, and date-night notes "
            "inside this ribbon-marked linen hardcover journal."
        ),
        category="Stationery",
        mood="Cozy",
        land="Cuddle Meadow",
        price_cents=1600,
        image_url="/images/cuddle-pile.png",
        mockup_type="notebook",
        rating=4.9,
        reviews_count=112,
        variants=[
            ProductVariant(id="var_linen_pink", label="Blush Linen", color_hex="#F4ACB7"),
            ProductVariant(id="var_linen_cocoa", label="Dudu Cocoa", color_hex="#C89F81"),
        ],
    ),

    # --- ZONE 2: PIGGYBACK PLAZA (5 items) ---
    Product(
        id="prod_piggyback_pin",
        slug="piggyback-enamel-pin",
        name="Piggyback Plaza Collector Enamel Pin",
        subtitle="Limited Park Edition • Hard enamel with rose-gold rim",
        description=(
            "Commemorate your stroll through Piggyback Plaza! Features a heavy-gauge "
            "enamel emblem on an official Bubu & Dudu Land collector backing card."
        ),
        category="Pins & Keychains",
        mood="Playful",
        land="Piggyback Plaza",
        price_cents=1400,
        image_url="/images/piggyback.png",
        mockup_type="pin",
        badge="Passport Stamp Item",
        rating=5.0,
        reviews_count=189,
        variants=[
            ProductVariant(id="var_rose_gold", label="Rose Gold Rim", color_hex="#E5989B"),
            ProductVariant(id="var_slate_blue", label="Plaza Slate Rim", color_hex="#7A9EB1"),
        ],
    ),
    Product(
        id="prod_piggyback_hoodie",
        slug="piggyback-cozy-hoodie",
        name="Piggyback Plaza Park Hoodie",
        subtitle="420gsm French terry • Matching couple's parkwear",
        description=(
            "Stay cozy during evening fireworks at Bubu & Dudu Land! Heavyweight cotton-blend "
            "hoodie with kangaroo pocket and embroidered park crest."
        ),
        category="Bags & Apparel",
        mood="Playful",
        land="Piggyback Plaza",
        price_cents=5200,
        compare_at_cents=6200,
        image_url="/images/piggyback.png",
        mockup_type="hoodie",
        badge="Parkwear Drop",
        rating=4.9,
        reviews_count=96,
        variants=[
            ProductVariant(id="var_blush_s_m", label="Bubu Blush (S/M)", color_hex="#F4ACB7"),
            ProductVariant(id="var_slate_s_m", label="Dudu Slate (S/M)", color_hex="#7A9EB1"),
            ProductVariant(id="var_blush_l_xl", label="Bubu Blush (L/XL)", color_hex="#F4ACB7"),
            ProductVariant(id="var_slate_l_xl", label="Dudu Slate (L/XL)", color_hex="#7A9EB1"),
        ],
    ),
    Product(
        id="prod_piggyback_cap",
        slug="piggyback-dad-cap",
        name="Piggyback Plaza Embroidered Park Cap",
        subtitle="100% brushed cotton twill • Adjustable brass buckle",
        description=(
            "Shade your eyes on sunny park strolls with this relaxed-fit dad cap "
            "featuring stitched Bubu & Dudu ears and crest."
        ),
        category="Bags & Apparel",
        mood="Playful",
        land="Piggyback Plaza",
        price_cents=2200,
        image_url="/images/piggyback.png",
        mockup_type="cap",
        rating=4.8,
        reviews_count=84,
        variants=[
            ProductVariant(id="var_cap_slate", label="Plaza Slate", color_hex="#7A9EB1"),
            ProductVariant(id="var_cap_cream", label="Vanilla Cream", color_hex="#FAF6F0"),
        ],
    ),
    Product(
        id="prod_piggyback_bottle",
        slug="piggyback-tumbler-bottle",
        name="Plaza Insulated Souvenir Tumbler (20oz)",
        subtitle="Double-wall stainless steel • Keeps drinks cold 24h",
        description=(
            "Stay hydrated while hopping from ride to ride! Powder-coated pastel "
            "tumbler with leak-proof straw lid."
        ),
        category="Home & Desk",
        mood="Playful",
        land="Piggyback Plaza",
        price_cents=2500,
        image_url="/images/piggyback.png",
        mockup_type="bottle",
        rating=4.9,
        reviews_count=147,
        variants=[
            ProductVariant(id="var_bottle_pink", label="Hoodie Pink", color_hex="#F9BEC7"),
            ProductVariant(id="var_bottle_blue", label="Dudu Blue", color_hex="#8ECAE6"),
        ],
    ),
    Product(
        id="prod_piggyback_plush_mini",
        slug="piggyback-pocket-plush",
        name="Piggyback Duo Bag-Clip Mini Plush",
        subtitle="5-inch pocket-sized plushie with lobster clasp",
        description=(
            "Take Bubu & Dudu everywhere! Soft velour mini plush duo ready to clip "
            "onto backpacks, purses, or belt loops."
        ),
        category="Plushies",
        mood="Playful",
        land="Piggyback Plaza",
        price_cents=1800,
        image_url="/images/piggyback.png",
        mockup_type="pillow",
        rating=4.9,
        reviews_count=208,
        variants=[
            ProductVariant(id="var_mini_pastel", label="Pastel Duo", color_hex="#FFE5EC"),
            ProductVariant(id="var_mini_cocoa", label="Cocoa Duo", color_hex="#D9B89C"),
        ],
    ),

    # --- ZONE 3: PAPER PLANE SKYPORT (5 items) ---
    Product(
        id="prod_paper_plane_tote",
        slug="paper-plane-tote",
        name="Skyport Boarding Pass Canvas Tote",
        subtitle="12oz organic cotton • Paper Plane Skyport exclusive",
        description=(
            "Your carry-all for souvenirs across Bubu & Dudu Land! Features reinforced "
            "straps, an inner passport pocket, and the Skyport paper-plane emblem."
        ),
        category="Bags & Apparel",
        mood="Adventure",
        land="Paper Plane Skyport",
        price_cents=2400,
        compare_at_cents=2900,
        image_url="/images/paper-plane.png",
        mockup_type="tote",
        badge="Skyport Exclusive",
        rating=4.8,
        reviews_count=114,
        variants=[
            ProductVariant(id="var_oat_canvas", label="Oatmeal Canvas", color_hex="#F3ECE1"),
            ProductVariant(id="var_sky_canvas", label="Skyport Pastel Blue", color_hex="#B5E2FA"),
        ],
    ),
    Product(
        id="prod_paper_plane_keychain",
        slug="paper-plane-keychain",
        name="Paper Plane Skyport Luggage Charm",
        subtitle="Double-sided 4mm acrylic with star clasp",
        description=(
            "Clip a piece of Paper Plane Skyport onto your backpack, suitcase, or keys. "
            "Crystal-clear epoxy dome with gold or silver star hardware."
        ),
        category="Pins & Keychains",
        mood="Adventure",
        land="Paper Plane Skyport",
        price_cents=1200,
        image_url="/images/paper-plane.png",
        mockup_type="keychain",
        rating=4.8,
        reviews_count=153,
        variants=[
            ProductVariant(id="var_gold_clasp", label="Gold Star Clasp", color_hex="#FFD166"),
            ProductVariant(id="var_silver_clasp", label="Silver Heart Clasp", color_hex="#D9E2EC"),
        ],
    ),
    Product(
        id="prod_skyport_passport_holder",
        slug="skyport-passport-cover",
        name="Skyport Vegan Leather Passport Cover",
        subtitle="Foil-stamped crest • 3 boarding pass & card slots",
        description=(
            "Travel in Bubu & Dudu style! Soft pebble vegan leather passport sleeve "
            "with sky-blue stitching and interior ticket pockets."
        ),
        category="Bags & Apparel",
        mood="Adventure",
        land="Paper Plane Skyport",
        price_cents=2100,
        image_url="/images/paper-plane.png",
        mockup_type="passport",
        badge="Traveler Hit",
        rating=4.9,
        reviews_count=163,
        variants=[
            ProductVariant(id="var_pass_sky", label="Skyport Blue", color_hex="#8ECAE6"),
            ProductVariant(id="var_pass_blush", label="Cloud Blush", color_hex="#F4ACB7"),
        ],
    ),
    Product(
        id="prod_skyport_deskmat",
        slug="skyport-flight-desk-mat",
        name="Skyport Pastel Horizon XL Desk Mat",
        subtitle="800×300mm stitched-edge smooth cloth pad",
        description=(
            "Bring the Paper Plane Skyport skyline to your desk setup. Anti-fray "
            "stitched edges with a non-slip natural rubber base."
        ),
        category="Home & Desk",
        mood="Adventure",
        land="Paper Plane Skyport",
        price_cents=2800,
        image_url="/images/paper-plane.png",
        mockup_type="deskmat",
        rating=4.9,
        reviews_count=131,
        variants=[
            ProductVariant(id="var_sky_horizon", label="Skyport Horizon", color_hex="#B5E2FA"),
            ProductVariant(id="var_butter_cloud", label="Sunset Cloud", color_hex="#FCE883"),
        ],
    ),
    Product(
        id="prod_skyport_pin",
        slug="skyport-wings-pin",
        name="Skyport Aviator Enamel Pin",
        subtitle="Glitter-enamel paper plane badge",
        description=(
            "Earn your Bubu & Dudu Land aviator wings! Sparkling sky-blue enamel "
            "pin with dual rubber clutches."
        ),
        category="Pins & Keychains",
        mood="Adventure",
        land="Paper Plane Skyport",
        price_cents=1300,
        image_url="/images/paper-plane.png",
        mockup_type="pin",
        rating=4.9,
        reviews_count=92,
        variants=[
            ProductVariant(id="var_aviator_sky", label="Sky Blue Glitter", color_hex="#5EB8E5"),
            ProductVariant(id="var_aviator_gold", label="Golden Cloud", color_hex="#FFD166"),
        ],
    ),

    # --- ZONE 4: STARLIGHT HEART PIER (5 items) ---
    Product(
        id="prod_heart_stars_mug",
        slug="heart-stars-mug",
        name="Starlight Pier Cocoa Ceramic Mug",
        subtitle="12oz matte-glaze stoneware • Starlight Heart Pier",
        description=(
            "Inspired by hot cocoa dates along Starlight Heart Pier. Dishwasher-safe "
            "stoneware with a warm pastel glaze and rounded comfort handle."
        ),
        category="Home & Desk",
        mood="Sweet",
        land="Starlight Heart Pier",
        price_cents=1900,
        image_url="/images/heart-stars.png",
        mockup_type="mug",
        badge="Souvenir Favorite",
        rating=4.9,
        reviews_count=267,
        variants=[
            ProductVariant(id="var_butter_yellow", label="Starlight Butter", color_hex="#FCE883"),
            ProductVariant(id="var_warm_cream", label="Pier Cream", color_hex="#FFF8E7"),
        ],
    ),
    Product(
        id="prod_starlight_snowglobe",
        slug="starlight-snow-globe",
        name="Starlight Pier Keepsake Snow Globe",
        subtitle="Hand-painted resin base • Shimmering star confetti",
        description=(
            "Shake to watch golden stars swirl around Bubu & Dudu! Our signature "
            "glass snow globe souvenir from the Starlight Heart Pier gift shop."
        ),
        category="Home & Desk",
        mood="Sweet",
        land="Starlight Heart Pier",
        price_cents=2900,
        compare_at_cents=3500,
        image_url="/images/heart-stars.png",
        mockup_type="snowglobe",
        badge="Collector's Globe",
        rating=5.0,
        reviews_count=221,
        variants=[
            ProductVariant(id="var_starlight_gold", label="Starlight Gold Base", color_hex="#FCE883"),
            ProductVariant(id="var_pier_blush", label="Pier Blush Base", color_hex="#F9BEC7"),
        ],
    ),
    Product(
        id="prod_starlight_notebook",
        slug="starlight-love-notes-pad",
        name="Starlight Pier Keepsake Sketchbook",
        subtitle="Thick 140gsm ivory paper • Gold-foil star cover",
        description=(
            "Write sweet letters or doodle Bubu & Dudu memories by the pier. "
            "Includes a sheet of matching star seal stickers."
        ),
        category="Stationery",
        mood="Sweet",
        land="Starlight Heart Pier",
        price_cents=1500,
        image_url="/images/heart-stars.png",
        mockup_type="notebook",
        rating=4.9,
        reviews_count=108,
        variants=[
            ProductVariant(id="var_star_butter", label="Butter Yellow", color_hex="#FCE883"),
            ProductVariant(id="var_star_rose", label="Sweetheart Rose", color_hex="#F9BEC7"),
        ],
    ),
    Product(
        id="prod_starlight_bottle",
        slug="starlight-boba-bottle",
        name="Starlight Pier Boba & Matcha Tumbler",
        subtitle="18oz glass-lined insulated bottle with wide straw",
        description=(
            "Sip iced matcha or boba while watching the Starlight Pier lantern parade. "
            "No metallic aftertaste with a snug silicone grip."
        ),
        category="Home & Desk",
        mood="Sweet",
        land="Starlight Heart Pier",
        price_cents=2300,
        image_url="/images/heart-stars.png",
        mockup_type="bottle",
        rating=4.8,
        reviews_count=134,
        variants=[
            ProductVariant(id="var_boba_cream", label="Vanilla Boba", color_hex="#FFF8E7"),
            ProductVariant(id="var_boba_butter", label="Starlight Lemon", color_hex="#FCE883"),
        ],
    ),
    Product(
        id="prod_couples_gift_box",
        slug="couples-gift-box",
        name="Grand Tour Couple's Souvenir Trunk",
        subtitle="Mug + Plush Pillow + Sticker Sheet + Park Keepsake Card",
        description=(
            "The ultimate Bubu & Dudu Land Grand Tour souvenir trunk! Wrapped in pastel "
            "tissue with a foil-stamped park map card and free express shipping."
        ),
        category="Gift Bundles",
        mood="Sweet",
        land="Starlight Heart Pier",
        price_cents=5400,
        compare_at_cents=6900,
        image_url="/images/heart-stars.png",
        mockup_type="giftbox",
        badge="Save $15",
        rating=5.0,
        reviews_count=312,
        variants=[
            ProductVariant(id="var_anniversary", label="Anniversary Edition", color_hex="#FF758F"),
            ProductVariant(id="var_just_because", label="Grand Tour Edition", color_hex="#8ECAE6"),
        ],
    ),

    # --- ZONE 5: SCOOTER BOARDWALK (5 items) ---
    Product(
        id="prod_scooter_backpack",
        slug="scooter-mini-backpack",
        name="Boardwalk Kick-Scooter Mini Plush Backpack",
        subtitle="Water-resistant nylon • Padded straps & heart zipper pull",
        description=(
            "Built for sunny scooter rides along Scooter Boardwalk! Lightweight pastel "
            "daypack with front zip pouch and embroidered Bubu & Dudu crest."
        ),
        category="Bags & Apparel",
        mood="Breezy",
        land="Scooter Boardwalk",
        price_cents=3800,
        compare_at_cents=4500,
        image_url="/images/scooter-boardwalk.png",
        mockup_type="backpack",
        badge="Boardwalk Hit",
        rating=4.9,
        reviews_count=164,
        variants=[
            ProductVariant(id="var_scooter_pink", label="Bubu Scooter Pink", color_hex="#FF8FA3"),
            ProductVariant(id="var_scooter_blue", label="Dudu Scooter Sky", color_hex="#8ECAE6"),
        ],
    ),
    Product(
        id="prod_scooter_windbreaker",
        slug="scooter-breezy-windbreaker",
        name="Breezy Boardwalk Colorblock Windbreaker",
        subtitle="Featherweight crinkled nylon • Packable boardwalk jacket",
        description=(
            "Catch the coastal breeze in style! Pastel colorblock windbreaker inspired "
            "by Bubu & Dudu's pink and blue boardwalk scooters."
        ),
        category="Bags & Apparel",
        mood="Breezy",
        land="Scooter Boardwalk",
        price_cents=5600,
        compare_at_cents=6600,
        image_url="/images/scooter-boardwalk.png",
        mockup_type="windbreaker",
        badge="New Arrival",
        rating=4.9,
        reviews_count=78,
        variants=[
            ProductVariant(id="var_wind_coral", label="Coral & Cream (S/M)", color_hex="#FF8FA3"),
            ProductVariant(id="var_wind_sky", label="Sky & Brick (S/M)", color_hex="#7EC8E3"),
            ProductVariant(id="var_wind_coral_lg", label="Coral & Cream (L/XL)", color_hex="#FF8FA3"),
        ],
    ),
    Product(
        id="prod_scooter_balloon_pin",
        slug="heart-balloon-enamel-pin",
        name="Heart Balloon Scooter Duo Enamel Pin",
        subtitle="2-piece linked chain pin • Hard enamel with gloss finish",
        description=(
            "Features Bubu on a pink scooter trailing a bright red heart balloon beside "
            "Dudu on his sky-blue scooter — joined by a dainty gold chain."
        ),
        category="Pins & Keychains",
        mood="Breezy",
        land="Scooter Boardwalk",
        price_cents=1500,
        image_url="/images/scooter-boardwalk.png",
        mockup_type="pin",
        badge="Passport Stamp Item",
        rating=5.0,
        reviews_count=142,
        variants=[
            ProductVariant(id="var_balloon_red", label="Heart Balloon Red", color_hex="#FF5C77"),
            ProductVariant(id="var_balloon_sky", label="Boardwalk Sky", color_hex="#8ECAE6"),
        ],
    ),
    Product(
        id="prod_scooter_bell",
        slug="scooter-chime-bell",
        name="Boardwalk Brass Handlebar Chime Bell",
        subtitle="Crisp ring • Fits scooters, bikes & strollers",
        description=(
            "Ring-ring! Let everyone know Bubu & Dudu are cruising by with this pastel "
            "powder-coated brass handlebar bell."
        ),
        category="Pins & Keychains",
        mood="Breezy",
        land="Scooter Boardwalk",
        price_cents=1600,
        image_url="/images/scooter-boardwalk.png",
        mockup_type="bell",
        rating=4.8,
        reviews_count=95,
        variants=[
            ProductVariant(id="var_bell_pink", label="Scooter Pink", color_hex="#F9BEC7"),
            ProductVariant(id="var_bell_mint", label="Boardwalk Sky", color_hex="#8ECAE6"),
        ],
    ),
    Product(
        id="prod_scooter_postcards",
        slug="boardwalk-postcard-set",
        name="Grand Tour 5-Land Illustrated Postcard Set",
        subtitle="5 thick 350gsm cotton art prints + wax-seal stickers",
        description=(
            "Collect all five iconic Bubu & Dudu Land scenes — from Cuddle Meadow to "
            "Scooter Boardwalk — ready to frame or mail to your favorite person."
        ),
        category="Stationery",
        mood="Breezy",
        land="Scooter Boardwalk",
        price_cents=1400,
        image_url="/images/scooter-boardwalk.png",
        mockup_type="postcard",
        rating=4.9,
        reviews_count=188,
        variants=[
            ProductVariant(id="var_post_classic", label="Matte Cotton Set", color_hex="#FFF8E7"),
            ProductVariant(id="var_post_coral", label="Coral Envelope Set", color_hex="#FFCAD4"),
        ],
    ),
]

ALL_LANDS: list[str] = [
    "Cuddle Meadow",
    "Piggyback Plaza",
    "Paper Plane Skyport",
    "Starlight Heart Pier",
    "Scooter Boardwalk",
]

PRODUCT_BY_ID: dict[str, Product] = {p.id: p for p in PRODUCTS}
PRODUCT_BY_SLUG: dict[str, Product] = {p.slug: p for p in PRODUCTS}

PROMO_CODES: dict[str, int] = {
    "BUBUDUDU10": 10,
    "COUPLE15": 15,
    "GRANDTOUR20": 20,
}

PASSPORT_PROMO_CODE = "GRANDTOUR20"
TOTAL_PARK_LANDS = len(ALL_LANDS)

FREE_SHIPPING_THRESHOLD_CENTS = 5000
STANDARD_SHIPPING_CENTS = 499


def get_product_and_variant(product_id: str, variant_id: str) -> tuple[Product, ProductVariant] | None:
    product = PRODUCT_BY_ID.get(product_id)
    if not product:
        return None
    for variant in product.variants:
        if variant.id == variant_id:
            return product, variant
    return None


def validate_promo_eligibility(promo_code: str, distinct_land_count: int) -> tuple[bool, str | None]:
    normalized = promo_code.strip().upper()
    if not normalized:
        return True, None
    if normalized not in PROMO_CODES:
        return False, "Promo code not recognized. Try BUBUDUDU10 or COUPLE15."
    if normalized == PASSPORT_PROMO_CODE and distinct_land_count < TOTAL_PARK_LANDS:
        return (
            False,
            f"{PASSPORT_PROMO_CODE} requires souvenirs from all {TOTAL_PARK_LANDS} Lands "
            f"({distinct_land_count}/{TOTAL_PARK_LANDS} stamped).",
        )
    return True, None


def compute_discount_cents(subtotal_cents: int, promo_code: str, distinct_land_count: int = TOTAL_PARK_LANDS) -> int:
    normalized = promo_code.strip().upper()
    ok, _ = validate_promo_eligibility(normalized, distinct_land_count)
    if not ok:
        return 0
    pct = PROMO_CODES.get(normalized, 0)
    if pct <= 0:
        return 0
    return (subtotal_cents * pct) // 100


def compute_shipping_cents(discounted_subtotal_cents: int) -> int:
    if discounted_subtotal_cents <= 0 or discounted_subtotal_cents >= FREE_SHIPPING_THRESHOLD_CENTS:
        return 0
    return STANDARD_SHIPPING_CENTS
