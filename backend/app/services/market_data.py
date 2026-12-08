# Illustrative prototype data only. Not live Agmarknet/data.gov.in data.
DEMO_PRODUCTS = [
    {"id": 1, "name": "Fresh Tomatoes", "farmer": "Ravi Farm", "location": "Mysuru, Karnataka", "price": 22, "unit": "kg", "category": "Vegetables", "emoji": "🍅"},
    {"id": 2, "name": "Red Onions", "farmer": "Lakshmi Farms", "location": "Mandya, Karnataka", "price": 28, "unit": "kg", "category": "Vegetables", "emoji": "🧅"},
    {"id": 3, "name": "Green Bananas", "farmer": "Namma Thota", "location": "Hunsur, Karnataka", "price": 36, "unit": "kg", "category": "Fruits", "emoji": "🍌"},
    {"id": 4, "name": "Potatoes", "farmer": "Sri Sai Farm", "location": "Nanjangud, Karnataka", "price": 25, "unit": "kg", "category": "Vegetables", "emoji": "🥔"},
]
DEMO_REFERENCE_PRICES = {"tomato": 22.0, "tomatoes": 22.0, "onion": 28.0, "onions": 28.0, "banana": 36.0, "bananas": 36.0, "potato": 25.0, "potatoes": 25.0}

def get_products():
    return {"data_mode": "DEMO DATA", "products": DEMO_PRODUCTS}

def get_reference_price(crop: str) -> float:
    return DEMO_REFERENCE_PRICES.get(crop.strip().lower(), 20.0)
