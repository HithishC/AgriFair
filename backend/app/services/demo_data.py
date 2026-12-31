"""Idempotent, visibly marked farmer-market records for local demonstrations."""

from datetime import datetime, timezone
import json

from app.services.auth import hash_password


DEMO_PASSWORD = "AgriFairDemo!2026"
DEMO_PRODUCE_IMAGE_URL = "https://images.unsplash.com/photo-1542838132-92c53300491e?w=640&auto=format&fit=crop&q=75"
DEMO_FARM_IMAGE_URL = "https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=1200&auto=format&fit=crop&q=78"
DEMO_CROP_IMAGE_URLS = {
    "Tomato": "https://images.unsplash.com/photo-1546094096-0df4bcaaa337?auto=format&fit=crop&w=900&q=78",
    "Onion": "https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&w=900&q=78",
    "Potato": "https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=900&q=78",
    "Green Chilli": "https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=900&q=78",
    "Brinjal": "https://images.unsplash.com/photo-1651339674958-e6e4d5675d35?auto=format&fit=crop&w=900&q=78",
    "Beans": "https://images.unsplash.com/photo-1594282486552-05b4d80fbb9f?auto=format&fit=crop&w=900&q=78",
    "Banana": "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?auto=format&fit=crop&w=900&q=78",
    "Mango": "https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=900&q=78",
}

DEMO_FARMERS = (
    {
        "name": "DEMO · Ravi Kumar",
        "email": "demo.ravi@agrifair.local",
        "phone": "+91 90000 01001",
        "location": "Kolar, Karnataka",
        "farm": "Ravi Demo Farm",
        "contact": "demo.ravi@agrifair.local",
    },
    {
        "name": "DEMO · Lakshmi Devi",
        "email": "demo.lakshmi@agrifair.local",
        "phone": "+91 90000 01002",
        "location": "Mysuru, Karnataka",
        "farm": "Lakshmi Demo Orchard",
        "contact": "demo.lakshmi@agrifair.local",
    },
    {
        "name": "DEMO · Manjunath Gowda",
        "email": "demo.manjunath@agrifair.local",
        "phone": "+91 90000 01003",
        "location": "Hassan, Karnataka",
        "farm": "Manjunath Demo Fields",
        "contact": "demo.manjunath@agrifair.local",
    },
)

DEMO_PRODUCTS = (
    ("Fresh Tomatoes", "Tomato", "Vegetables", "A - Premium", "Farm fresh tomatoes, sorted and ready for local buyers.", 32.0, 50.0, 0, "Hulimangala APMC"),
    ("Red Onion", "Onion", "Vegetables", "A - Grade", "Firm red onions from this week's harvest.", 28.0, 80.0, 0, "Kolar APMC"),
    ("Fresh Potato", "Potato", "Vegetables", "Local", "Clean, firm potatoes packed at the farm.", 24.0, 65.0, 0, "Kolar APMC"),
    ("Green Chilli", "Green Chilli", "Vegetables", "Medium", "Fresh green chillies picked for the morning market.", 46.0, 18.0, 1, "Mysuru APMC"),
    ("Purple Brinjal", "Brinjal", "Vegetables", "A - Grade", "Tender brinjal with a fresh farm finish.", 36.0, 30.0, 2, "Hassan APMC"),
    ("Fresh Beans", "Beans", "Vegetables", "Premium", "Crisp beans harvested locally.", 52.0, 22.0, 2, "Hassan APMC"),
    ("Ripe Banana", "Banana", "Fruits", "Table ripe", "Naturally ripened bananas, sold by kilogram.", 48.0, 45.0, 1, "Mysuru APMC"),
    ("Seasonal Mango", "Mango", "Fruits", "Seasonal", "Seasonal mangoes selected for freshness.", 95.0, 25.0, 1, "Mysuru APMC"),
)


def seed_demo_data(connection):
    """Insert only missing DEMO identities and their named demo listings."""
    now = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    accounts = {}
    password_hash = None
    for farmer in DEMO_FARMERS:
        row = connection.execute(
            "SELECT id, is_demo FROM users WHERE email = ? COLLATE NOCASE",
            (farmer["email"],),
        ).fetchone()
        if row:
            # A user with the same address is left untouched, even if it predates
            # demo seeding; no ownership is inferred or changed.
            accounts[farmer["email"]] = (row["id"], bool(row["is_demo"]))
            continue
        if password_hash is None:
            password_hash = hash_password(DEMO_PASSWORD)
        cursor = connection.execute(
            """INSERT INTO users
               (name, email, phone, password_hash, role, location, is_demo)
               VALUES (?, ?, ?, ?, 'farmer', ?, 1)""",
            (farmer["name"], farmer["email"], farmer["phone"], password_hash, farmer["location"]),
        )
        accounts[farmer["email"]] = (cursor.lastrowid, True)

    for name, crop, category, grade, description, price, quantity, farmer_index, market in DEMO_PRODUCTS:
        farmer = DEMO_FARMERS[farmer_index]
        email = farmer["email"]
        farmer_id, is_demo = accounts[email]
        if not is_demo:
            continue
        exists = connection.execute(
            "SELECT 1 FROM products WHERE farmer_id = ? AND name = ? AND is_demo = 1",
            (farmer_id, name),
        ).fetchone()
        if exists:
            continue
        connection.execute(
            """INSERT INTO products
               (farmer_id, name, crop, category, grade, description, price_per_kg,
                quantity_kg, image_url, location, market, available, created_at,
                updated_at, is_demo)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 1)""",
            (farmer_id, name, crop, category, grade, description, price, quantity,
             DEMO_CROP_IMAGE_URLS.get(crop, DEMO_PRODUCE_IMAGE_URL),
             farmer["location"], market, now, now),
        )

    for farmer in DEMO_FARMERS:
        farmer_id, is_demo = accounts[farmer["email"]]
        if not is_demo:
            continue
        if connection.execute(
            "SELECT 1 FROM farm_profiles WHERE farmer_id = ?", (farmer_id,)
        ).fetchone():
            continue
        district, state = farmer["location"].split(", ", 1)
        crops = [item[1] for item in DEMO_PRODUCTS if DEMO_FARMERS[item[7]]["email"] == farmer["email"]]
        connection.execute(
            """INSERT INTO farm_profiles
               (farmer_id, farm_name, village, district, state, description,
                crops_json, practices, cover_image, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (farmer_id, farmer["farm"], district, district, state,
             "DEMO farm profile for AgriFair marketplace walkthroughs.",
             json.dumps(crops), "Seasonal produce listed for demonstration.",
             DEMO_FARM_IMAGE_URL, now, now),
        )
