"""Parameterised SQLite operations for AgriFair accounts and trade."""

from datetime import datetime, timezone
import json
import sqlite3
import secrets

from app.database import connect, transaction


class MarketplaceError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def public_user(row):
    if row is None:
        return None
    result = {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "phone": row["phone"],
        "role": row["role"],
        "created_at": row["created_at"],
        "is_demo": bool(row["is_demo"]),
    }
    if row["role"] == "farmer":
        result["location"] = row["location"]
    else:
        result["delivery_address"] = row["delivery_address"]
    return result


def create_user(*, name, email, phone, password_hash, role, location=None, delivery_address=None):
    try:
        with transaction(immediate=True) as connection:
            cursor = connection.execute(
                """INSERT INTO users
                   (name, email, phone, password_hash, role, location, delivery_address)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (name.strip(), email.strip().lower(), phone.strip(), password_hash,
                 role, location, delivery_address),
            )
            row = connection.execute(
                "SELECT * FROM users WHERE id = ?", (cursor.lastrowid,)
            ).fetchone()
            return public_user(row)
    except sqlite3.IntegrityError as error:
        if "users.email" in str(error).lower() or "unique" in str(error).lower():
            raise MarketplaceError(409, "An account with this email already exists.") from error
        raise


def get_user_by_email(email):
    with connect() as connection:
        return connection.execute(
            "SELECT * FROM users WHERE email = ? COLLATE NOCASE",
            (email.strip().lower(),),
        ).fetchone()


def get_user(user_id: int):
    with connect() as connection:
        row = connection.execute(
            "SELECT * FROM users WHERE id = ?", (user_id,)
        ).fetchone()
        return public_user(row)


def update_profile(user_id: int, role: str, changes: dict):
    allowed = {"name", "phone"}
    allowed.add("location" if role == "farmer" else "delivery_address")
    changes = {key: value.strip() if isinstance(value, str) else value
               for key, value in changes.items() if key in allowed}
    if not changes:
        raise MarketplaceError(400, "No profile changes were supplied.")
    assignments = ", ".join(f"{column} = ?" for column in changes)
    values = list(changes.values()) + [user_id]
    with transaction(immediate=True) as connection:
        connection.execute(f"UPDATE users SET {assignments} WHERE id = ?", values)
        row = connection.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return public_user(row)


def _product(row):
    if row is None:
        return None
    crop = row["crop"].strip()
    category = row["category"].strip()
    normalized_crop = " ".join(crop.casefold().split())
    if normalized_crop in {"tomato", "onion", "potato", "brinjal", "green chilli", "green chili"}:
        category = "Vegetables"
    else:
        category_aliases = {
            "vegetable": "Vegetables", "vegetables": "Vegetables", "veg": "Vegetables",
            "fruit": "Fruits", "fruits": "Fruits",
            "grain": "Grains", "grains": "Grains",
            "pulse": "Pulses", "pulses": "Pulses",
        }
        category = category_aliases.get(category.casefold(), category)
    return {
        "id": row["id"],
        "farmer_id": row["farmer_id"],
        "farmer": row["farmer_name"],
        "farmer_contact": row["farmer_email"] if row["is_demo"] else None,
        "name": row["name"],
        "crop": crop,
        "category": category,
        "grade": row["grade"] or "",
        "description": row["description"],
        "price": round(row["price_per_kg"], 2),
        "price_per_kg": round(row["price_per_kg"], 2),
        "unit": "kg",
        "quantity_kg": round(row["quantity_kg"], 3),
        "available": bool(row["available"]),
        "image": row["image_url"] or "",
        "image_url": row["image_url"],
        "location": row["location"],
        "market": row["market"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "is_demo": bool(row["is_demo"]),
    }


PRODUCT_SELECT = """SELECT p.*, u.name AS farmer_name, u.email AS farmer_email
                     FROM products p
                     JOIN users u ON u.id = p.farmer_id AND u.role = 'farmer'"""


def list_products(*, query=None, category=None, location=None, min_price=None,
                  max_price=None, sort="newest", include_unavailable=False, farmer_id=None):
    clauses = []
    values = []
    if not include_unavailable:
        clauses.extend(["p.available = 1", "p.quantity_kg > 0"])
    if farmer_id is not None:
        clauses.append("p.farmer_id = ?")
        values.append(farmer_id)
    if query:
        search = f"%{query.strip()}%"
        clauses.append("(p.name LIKE ? OR p.crop LIKE ? OR p.description LIKE ? OR u.name LIKE ? OR p.location LIKE ? OR p.market LIKE ?)")
        values.extend([search] * 6)
    if category:
        normalized_category = category.strip().casefold()
        if normalized_category in {"vegetable", "vegetables", "veg"}:
            clauses.append(
                "(LOWER(TRIM(p.category)) IN ('vegetable', 'vegetables', 'veg') "
                "OR LOWER(TRIM(p.crop)) IN ('tomato', 'onion', 'potato', 'brinjal', 'green chilli', 'green chili'))"
            )
        elif normalized_category in {"fruit", "fruits"}:
            clauses.append("LOWER(TRIM(p.category)) IN ('fruit', 'fruits')")
        elif normalized_category in {"grain", "grains"}:
            clauses.append("LOWER(TRIM(p.category)) IN ('grain', 'grains')")
        elif normalized_category in {"pulse", "pulses"}:
            clauses.append("LOWER(TRIM(p.category)) IN ('pulse', 'pulses')")
        else:
            clauses.append("LOWER(TRIM(p.category)) = ?")
            values.append(normalized_category)
    if location:
        clauses.append("(p.location LIKE ? OR p.market LIKE ?)")
        values.extend([f"%{location.strip()}%"] * 2)
    if min_price is not None:
        clauses.append("p.price_per_kg >= ?")
        values.append(min_price)
    if max_price is not None:
        clauses.append("p.price_per_kg <= ?")
        values.append(max_price)
    order_by = {
        "price_asc": "p.price_per_kg ASC, p.created_at DESC",
        "price_desc": "p.price_per_kg DESC, p.created_at DESC",
        "quantity_desc": "p.quantity_kg DESC, p.created_at DESC",
        "oldest": "p.created_at ASC",
        "newest": "p.created_at DESC",
    }.get(sort, "p.created_at DESC")
    where = f" WHERE {' AND '.join(clauses)}" if clauses else ""
    with connect() as connection:
        rows = connection.execute(
            f"{PRODUCT_SELECT}{where} ORDER BY {order_by}", values
        ).fetchall()
        return [_product(row) for row in rows]


def get_product(product_id: int, *, public_only=True):
    clauses = ["p.id = ?"]
    if public_only:
        clauses.extend(["p.available = 1", "p.quantity_kg > 0"])
    with connect() as connection:
        row = connection.execute(
            f"{PRODUCT_SELECT} WHERE {' AND '.join(clauses)}", (product_id,)
        ).fetchone()
        if row is None:
            raise MarketplaceError(404, "Product not found or unavailable.")
        return _product(row)


def create_product(farmer_id: int, data: dict):
    now = _now()
    with transaction(immediate=True) as connection:
        cursor = connection.execute(
            """INSERT INTO products
               (farmer_id, name, crop, category, grade, description, price_per_kg,
                quantity_kg, image_url, location, market, available, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (farmer_id, data["name"].strip(), data["crop"].strip(),
             data["category"].strip(), data.get("grade", "").strip(),
             data.get("description", "").strip(),
             round(float(data["price_per_kg"]), 2), round(float(data["quantity_kg"]), 3),
             data.get("image_url"), data["location"].strip(),
             data.get("market", "").strip(), int(data.get("available", True)), now, now),
        )
        row = connection.execute(
            f"{PRODUCT_SELECT} WHERE p.id = ?", (cursor.lastrowid,)
        ).fetchone()
        return _product(row)


def update_product(farmer_id: int, product_id: int, changes: dict):
    allowed = {
        "name", "crop", "category", "grade", "description", "price_per_kg",
        "quantity_kg", "image_url", "location", "market", "available",
    }
    changes = {key: value for key, value in changes.items() if key in allowed}
    if not changes:
        raise MarketplaceError(400, "No product changes were supplied.")
    for key in ("name", "crop", "category", "grade", "description", "location", "market"):
        if key in changes and isinstance(changes[key], str):
            changes[key] = changes[key].strip()
    if "price_per_kg" in changes:
        changes["price_per_kg"] = round(float(changes["price_per_kg"]), 2)
    if "quantity_kg" in changes:
        changes["quantity_kg"] = round(float(changes["quantity_kg"]), 3)
    if "available" in changes:
        changes["available"] = int(bool(changes["available"]))
    assignments = ", ".join(f"{key} = ?" for key in changes)
    values = list(changes.values()) + [_now(), product_id, farmer_id]
    with transaction(immediate=True) as connection:
        cursor = connection.execute(
            f"UPDATE products SET {assignments}, updated_at = ? WHERE id = ? AND farmer_id = ?",
            values,
        )
        if cursor.rowcount != 1:
            raise MarketplaceError(404, "Product not found.")
        row = connection.execute(
            f"{PRODUCT_SELECT} WHERE p.id = ? AND p.farmer_id = ?",
            (product_id, farmer_id),
        ).fetchone()
        return _product(row)


def delete_product(farmer_id: int, product_id: int):
    with transaction(immediate=True) as connection:
        cursor = connection.execute(
            "DELETE FROM products WHERE id = ? AND farmer_id = ?",
            (product_id, farmer_id),
        )
        if cursor.rowcount != 1:
            raise MarketplaceError(404, "Product not found.")
    return {"deleted": True, "product_id": product_id}


def _cart(connection, buyer_id):
    rows = connection.execute(
        """SELECT c.product_id, c.quantity_kg, p.name, p.crop, p.category, p.grade,
                  p.price_per_kg, p.quantity_kg AS available_quantity_kg,
                  p.available, p.image_url, p.location, p.market, p.is_demo,
                  u.name AS farmer_name, u.email AS farmer_email
           FROM cart_items c
           JOIN products p ON p.id = c.product_id
           JOIN users u ON u.id = p.farmer_id
           WHERE c.buyer_id = ? ORDER BY c.created_at""",
        (buyer_id,),
    ).fetchall()
    items = []
    for row in rows:
        item = {
            "product_id": row["product_id"],
            "name": row["name"],
            "crop": row["crop"],
            "category": row["category"],
            "grade": row["grade"] or "",
            "farmer": row["farmer_name"],
            "farmer_contact": row["farmer_email"] if row["is_demo"] else None,
            "is_demo": bool(row["is_demo"]),
            "price_per_kg": round(row["price_per_kg"], 2),
            "quantity_kg": round(row["quantity_kg"], 3),
            "available_quantity_kg": round(row["available_quantity_kg"], 3),
            "available": bool(row["available"]),
            "image": row["image_url"] or "",
            "location": row["location"],
            "market": row["market"],
        }
        item["line_total"] = round(item["price_per_kg"] * item["quantity_kg"], 2)
        items.append(item)
    return {"items": items, "subtotal": round(sum(x["line_total"] for x in items), 2)}


def get_cart(buyer_id: int):
    with connect() as connection:
        return _cart(connection, buyer_id)


def add_cart_item(buyer_id: int, product_id: int, quantity_kg: float):
    with transaction(immediate=True) as connection:
        product = connection.execute(
            "SELECT id, available, quantity_kg FROM products WHERE id = ?",
            (product_id,),
        ).fetchone()
        if product is None or not product["available"] or product["quantity_kg"] <= 0:
            raise MarketplaceError(409, "This product is unavailable.")
        current = connection.execute(
            "SELECT quantity_kg FROM cart_items WHERE buyer_id = ? AND product_id = ?",
            (buyer_id, product_id),
        ).fetchone()
        total = quantity_kg + (current["quantity_kg"] if current else 0)
        if total > product["quantity_kg"]:
            raise MarketplaceError(409, "Requested quantity exceeds available stock.")
        connection.execute(
            """INSERT INTO cart_items (buyer_id, product_id, quantity_kg, updated_at)
               VALUES (?, ?, ?, ?)
               ON CONFLICT(buyer_id, product_id) DO UPDATE SET
               quantity_kg = excluded.quantity_kg, updated_at = excluded.updated_at""",
            (buyer_id, product_id, round(total, 3), _now()),
        )
        return _cart(connection, buyer_id)


def update_cart_item(buyer_id: int, product_id: int, quantity_kg: float):
    with transaction(immediate=True) as connection:
        product = connection.execute(
            "SELECT available, quantity_kg FROM products WHERE id = ?",
            (product_id,),
        ).fetchone()
        if product is None or not product["available"]:
            raise MarketplaceError(409, "This product is unavailable.")
        if quantity_kg > product["quantity_kg"]:
            raise MarketplaceError(409, "Requested quantity exceeds available stock.")
        cursor = connection.execute(
            "UPDATE cart_items SET quantity_kg = ?, updated_at = ? WHERE buyer_id = ? AND product_id = ?",
            (round(quantity_kg, 3), _now(), buyer_id, product_id),
        )
        if cursor.rowcount != 1:
            raise MarketplaceError(404, "Cart item not found.")
        return _cart(connection, buyer_id)


def remove_cart_item(buyer_id: int, product_id: int):
    with transaction(immediate=True) as connection:
        connection.execute(
            "DELETE FROM cart_items WHERE buyer_id = ? AND product_id = ?",
            (buyer_id, product_id),
        )
        return _cart(connection, buyer_id)


def _order_items(connection, farmer_order_id):
    rows = connection.execute(
        "SELECT * FROM order_items WHERE farmer_order_id = ? ORDER BY id",
        (farmer_order_id,),
    ).fetchall()
    return [
        {
            "id": row["id"],
            "product_id": row["product_id"],
            "product_name": row["product_name"],
            "crop": row["crop"],
            "category": row["category"],
            "grade": row["grade"] or "",
            "is_demo": bool(row["is_demo"]),
            "location": row["location"],
            "quantity_kg": round(row["quantity_kg"], 3),
            "price_at_purchase": round(row["price_at_purchase"], 2),
            "line_total": round(row["line_total"], 2),
        }
        for row in rows
    ]


def _farmer_orders(connection, order_id):
    rows = connection.execute(
        """SELECT fo.*, u.name AS farmer_name
           FROM farmer_orders fo JOIN users u ON u.id = fo.farmer_id
           WHERE fo.order_id = ? ORDER BY fo.id""",
        (order_id,),
    ).fetchall()
    result = []
    for row in rows:
        items = _order_items(connection, row["id"])
        result.append({
            "id": row["id"],
            "farmer_id": row["farmer_id"],
            "farmer": row["farmer_name"],
            "status": row["status"],
            "items": items,
            "subtotal": round(sum(item["line_total"] for item in items), 2),
            "created_at": row["created_at"],
        })
    return result


def _buyer_order(connection, row):
    farmer_orders = _farmer_orders(connection, row["id"])
    statuses = [item["status"] for item in farmer_orders]
    status = statuses[0] if statuses and all(x == statuses[0] for x in statuses) else row["status"]
    return {
        "id": row["order_code"],
        "order_code": row["order_code"],
        "buyer_id": row["buyer_id"],
        "delivery_address": row["delivery_address"],
        "payment_method": row["payment_method"],
        "status": status,
        "subtotal": round(sum(part["subtotal"] for part in farmer_orders), 2),
        "created_at": row["created_at"],
        "farmer_orders": farmer_orders,
    }


def create_order(buyer_id: int, delivery_address: str, payment_method: str):
    with transaction(immediate=True) as connection:
        cart_rows = connection.execute(
            """SELECT c.product_id, c.quantity_kg, p.name, p.crop, p.category, p.grade,
                      p.price_per_kg, p.quantity_kg AS stock, p.available,
                      p.location, p.farmer_id, p.is_demo
               FROM cart_items c JOIN products p ON p.id = c.product_id
               WHERE c.buyer_id = ? ORDER BY p.farmer_id, p.id""",
            (buyer_id,),
        ).fetchall()
        if not cart_rows:
            raise MarketplaceError(400, "Your cart is empty.")
        order_code = f"AF-{datetime.now(timezone.utc):%Y%m%d}-{secrets.token_hex(4).upper()}"
        now = _now()
        cursor = connection.execute(
            """INSERT INTO orders
               (order_code, buyer_id, delivery_address, payment_method, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, 'Pending', ?, ?)""",
            (order_code, buyer_id, delivery_address.strip(), payment_method, now, now),
        )
        order_id = cursor.lastrowid
        by_farmer = {}
        for item in cart_rows:
            if not item["available"] or item["quantity_kg"] > item["stock"]:
                raise MarketplaceError(
                    409,
                    f"Insufficient stock for {item['name']}. Update your cart and try again.",
                )
            changed = connection.execute(
                """UPDATE products SET quantity_kg = quantity_kg - ?, updated_at = ?
                   WHERE id = ? AND available = 1 AND quantity_kg >= ?""",
                (item["quantity_kg"], now, item["product_id"], item["quantity_kg"]),
            )
            if changed.rowcount != 1:
                raise MarketplaceError(
                    409,
                    f"Insufficient stock for {item['name']}. Update your cart and try again.",
                )
            farmer_id = item["farmer_id"]
            if farmer_id not in by_farmer:
                fo = connection.execute(
                    """INSERT INTO farmer_orders (order_id, farmer_id, status, created_at, updated_at)
                       VALUES (?, ?, 'Pending', ?, ?)""",
                    (order_id, farmer_id, now, now),
                )
                by_farmer[farmer_id] = fo.lastrowid
            quantity = round(item["quantity_kg"], 3)
            unit_price = round(item["price_per_kg"], 2)
            connection.execute(
                """INSERT INTO order_items
                   (farmer_order_id, product_id, product_name, crop, category, grade, is_demo,
                    location, quantity_kg, price_at_purchase, line_total)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (by_farmer[farmer_id], item["product_id"], item["name"], item["crop"],
                 item["category"], item["grade"] or "", int(bool(item["is_demo"])), item["location"], quantity, unit_price,
                 round(quantity * unit_price, 2)),
            )
        connection.execute("DELETE FROM cart_items WHERE buyer_id = ?", (buyer_id,))
        row = connection.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
        return _buyer_order(connection, row)


def buyer_orders(buyer_id: int):
    with connect() as connection:
        rows = connection.execute(
            "SELECT * FROM orders WHERE buyer_id = ? ORDER BY created_at DESC, id DESC",
            (buyer_id,),
        ).fetchall()
        return [_buyer_order(connection, row) for row in rows]


def buyer_order(buyer_id: int, order_code: str):
    with connect() as connection:
        row = connection.execute(
            "SELECT * FROM orders WHERE buyer_id = ? AND order_code = ?",
            (buyer_id, order_code),
        ).fetchone()
        if row is None:
            raise MarketplaceError(404, "Order not found.")
        return _buyer_order(connection, row)


def farmer_orders(farmer_id: int):
    with connect() as connection:
        rows = connection.execute(
            """SELECT fo.*, o.order_code, o.buyer_id, o.delivery_address,
                      o.payment_method, o.created_at AS order_date, u.name AS buyer_name
               FROM farmer_orders fo
               JOIN orders o ON o.id = fo.order_id
               JOIN users u ON u.id = o.buyer_id
               WHERE fo.farmer_id = ? ORDER BY fo.created_at DESC, fo.id DESC""",
            (farmer_id,),
        ).fetchall()
        result = []
        for row in rows:
            items = _order_items(connection, row["id"])
            result.append({
                "id": row["id"],
                "order_code": row["order_code"],
                "buyer_id": row["buyer_id"],
                "buyer_name": row["buyer_name"],
                "delivery_address": row["delivery_address"],
                "payment_method": row["payment_method"],
                "status": row["status"],
                "created_at": row["order_date"],
                "items": items,
                "subtotal": round(sum(item["line_total"] for item in items), 2),
            })
        return result


ORDER_TRANSITIONS = {
    "Pending": {"Accepted", "Rejected"},
    "Accepted": {"Processing"},
    "Processing": {"Shipped"},
    "Shipped": {"Delivered"},
    "Rejected": set(),
    "Delivered": set(),
}


def update_farmer_order(farmer_id: int, farmer_order_id: int, new_status: str):
    if new_status not in ORDER_TRANSITIONS:
        raise MarketplaceError(422, "Unsupported order status.")
    with transaction(immediate=True) as connection:
        row = connection.execute(
            "SELECT * FROM farmer_orders WHERE id = ? AND farmer_id = ?",
            (farmer_order_id, farmer_id),
        ).fetchone()
        if row is None:
            raise MarketplaceError(404, "Order not found.")
        current = row["status"]
        if new_status not in ORDER_TRANSITIONS.get(current, set()):
            raise MarketplaceError(409, f"Order cannot transition from {current} to {new_status}.")
        if new_status == "Rejected":
            items = connection.execute(
                "SELECT product_id, quantity_kg FROM order_items WHERE farmer_order_id = ?",
                (farmer_order_id,),
            ).fetchall()
            for item in items:
                if item["product_id"] is not None:
                    connection.execute(
                        "UPDATE products SET quantity_kg = quantity_kg + ?, updated_at = ? WHERE id = ?",
                        (item["quantity_kg"], _now(), item["product_id"]),
                    )
        connection.execute(
            "UPDATE farmer_orders SET status = ?, updated_at = ? WHERE id = ?",
            (new_status, _now(), farmer_order_id),
        )
        statuses = [r["status"] for r in connection.execute(
            "SELECT status FROM farmer_orders WHERE order_id = ?", (row["order_id"],)
        ).fetchall()]
        parent_status = statuses[0] if statuses and all(x == statuses[0] for x in statuses) else "Partially fulfilled"
        connection.execute(
            "UPDATE orders SET status = ?, updated_at = ? WHERE id = ?",
            (parent_status, _now(), row["order_id"]),
        )
        updated = connection.execute(
            """SELECT fo.*, o.order_code, o.buyer_id, o.delivery_address,
                      o.payment_method, o.created_at AS order_date, u.name AS buyer_name
               FROM farmer_orders fo JOIN orders o ON o.id = fo.order_id
               JOIN users u ON u.id = o.buyer_id WHERE fo.id = ?""",
            (farmer_order_id,),
        ).fetchone()
        items = _order_items(connection, farmer_order_id)
        return {
            "id": updated["id"], "order_code": updated["order_code"],
            "buyer_id": updated["buyer_id"], "buyer_name": updated["buyer_name"],
            "delivery_address": updated["delivery_address"],
            "payment_method": updated["payment_method"], "status": updated["status"],
            "created_at": updated["order_date"], "items": items,
            "subtotal": round(sum(item["line_total"] for item in items), 2),
        }


def farmer_summary(farmer_id: int):
    with connect() as connection:
        listings = connection.execute(
            """SELECT COUNT(*) AS total,
                      SUM(CASE WHEN available = 1 AND quantity_kg > 0 THEN 1 ELSE 0 END) AS available,
                      COALESCE(SUM(CASE WHEN available = 1 AND quantity_kg > 0 THEN quantity_kg ELSE 0 END), 0) AS inventory_kg
               FROM products WHERE farmer_id = ?""",
            (farmer_id,),
        ).fetchone()
        orders = connection.execute(
            """SELECT COUNT(*) AS total,
                      SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
                      SUM(CASE WHEN status = 'Delivered' THEN 1 ELSE 0 END) AS completed
               FROM farmer_orders WHERE farmer_id = ?""",
            (farmer_id,),
        ).fetchone()
        sales = connection.execute(
            """SELECT COALESCE(SUM(oi.line_total), 0) AS total
               FROM order_items oi JOIN farmer_orders fo ON fo.id = oi.farmer_order_id
               WHERE fo.farmer_id = ? AND fo.status = 'Delivered'""",
            (farmer_id,),
        ).fetchone()["total"]
        return {
            "total_listings": listings["total"] or 0,
            "available_listings": listings["available"] or 0,
            "total_inventory_kg": round(listings["inventory_kg"] or 0, 3),
            "total_orders": orders["total"] or 0,
            "pending_orders": orders["pending"] or 0,
            "completed_orders": orders["completed"] or 0,
            "completed_sales": round(sales, 2),
        }


def _farm_profile(connection, row, *, include_products=False):
    if row is None:
        return None
    photos = connection.execute(
        "SELECT id, image_path, created_at FROM farm_photos WHERE farm_id = ? ORDER BY id",
        (row["id"],),
    ).fetchall()
    result = {
        "id": row["id"],
        "farmer_id": row["farmer_id"],
        "farm_name": row["farm_name"],
        "farmer_name": row["farmer_name"],
        "village": row["village"],
        "district": row["district"],
        "state": row["state"],
        "location": ", ".join(part for part in (row["village"], row["district"], row["state"]) if part),
        "description": row["description"],
        "crops_grown": json.loads(row["crops_json"]),
        "farming_practices": row["practices"],
        "cover_image": row["cover_image"],
        "photos": [{"id": photo["id"], "image_url": photo["image_path"], "created_at": photo["created_at"]} for photo in photos],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }
    if include_products:
        result["products"] = list_products(farmer_id=row["farmer_id"], sort="newest")
    return result


FARM_SELECT = """SELECT f.*, u.name AS farmer_name
                 FROM farm_profiles f JOIN users u ON u.id = f.farmer_id
                 WHERE u.role = 'farmer'"""


def get_farmer_farm(farmer_id: int):
    with connect() as connection:
        row = connection.execute(
            f"{FARM_SELECT} AND f.farmer_id = ?", (farmer_id,)
        ).fetchone()
        return _farm_profile(connection, row)


def save_farmer_farm(farmer_id: int, data: dict):
    now = _now()
    with transaction(immediate=True) as connection:
        connection.execute(
            """INSERT INTO farm_profiles
               (farmer_id, farm_name, village, district, state, description, crops_json, practices, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(farmer_id) DO UPDATE SET farm_name = excluded.farm_name,
                 village = excluded.village, district = excluded.district,
                 state = excluded.state, description = excluded.description,
                 crops_json = excluded.crops_json, practices = excluded.practices,
                 updated_at = excluded.updated_at""",
            (farmer_id, data["farm_name"].strip(), data["village"].strip(),
             data["district"].strip(), data["state"].strip(),
             data.get("description", "").strip(), json.dumps(data.get("crops_grown", [])),
             data.get("farming_practices", "").strip(), now, now),
        )
        row = connection.execute(
            f"{FARM_SELECT} AND f.farmer_id = ?", (farmer_id,)
        ).fetchone()
        return _farm_profile(connection, row)


def set_farm_cover(farmer_id: int, image_ref: str):
    with transaction(immediate=True) as connection:
        row = connection.execute(
            "SELECT id, cover_image FROM farm_profiles WHERE farmer_id = ?", (farmer_id,)
        ).fetchone()
        if row is None:
            raise MarketplaceError(404, "Create your farm profile before uploading a cover photo.")
        connection.execute(
            "UPDATE farm_profiles SET cover_image = ?, updated_at = ? WHERE id = ?",
            (image_ref, _now(), row["id"]),
        )
        return row["cover_image"]


def add_farm_photo(farmer_id: int, image_ref: str):
    with transaction(immediate=True) as connection:
        farm = connection.execute(
            "SELECT id FROM farm_profiles WHERE farmer_id = ?", (farmer_id,)
        ).fetchone()
        if farm is None:
            raise MarketplaceError(404, "Create your farm profile before adding gallery photos.")
        count = connection.execute(
            "SELECT COUNT(*) AS total FROM farm_photos WHERE farm_id = ?", (farm["id"],)
        ).fetchone()["total"]
        if count >= 12:
            raise MarketplaceError(409, "A farm gallery can contain up to 12 photos.")
        cursor = connection.execute(
            "INSERT INTO farm_photos (farm_id, image_path) VALUES (?, ?)",
            (farm["id"], image_ref),
        )
        return {"id": cursor.lastrowid, "image_url": image_ref}


def clear_farm_cover(farmer_id: int):
    with transaction(immediate=True) as connection:
        row = connection.execute(
            "SELECT cover_image FROM farm_profiles WHERE farmer_id = ?", (farmer_id,)
        ).fetchone()
        if row is None:
            raise MarketplaceError(404, "Farm profile not found.")
        connection.execute(
            "UPDATE farm_profiles SET cover_image = NULL, updated_at = ? WHERE farmer_id = ?",
            (_now(), farmer_id),
        )
        return row["cover_image"]


def remove_farm_photo(farmer_id: int, photo_id: int):
    with transaction(immediate=True) as connection:
        row = connection.execute(
            """SELECT p.image_path FROM farm_photos p
               JOIN farm_profiles f ON f.id = p.farm_id
               WHERE p.id = ? AND f.farmer_id = ?""",
            (photo_id, farmer_id),
        ).fetchone()
        if row is None:
            raise MarketplaceError(404, "Farm photo not found.")
        connection.execute("DELETE FROM farm_photos WHERE id = ?", (photo_id,))
        return row["image_path"]


def list_farms():
    with connect() as connection:
        rows = connection.execute(f"{FARM_SELECT} ORDER BY f.updated_at DESC, f.id DESC").fetchall()
        return [_farm_profile(connection, row) for row in rows]


def get_farm(farm_id: int):
    with connect() as connection:
        row = connection.execute(f"{FARM_SELECT} AND f.id = ?", (farm_id,)).fetchone()
        if row is None:
            raise MarketplaceError(404, "Farm not found.")
        return _farm_profile(connection, row, include_products=True)


def set_product_image(farmer_id: int, product_id: int, image_ref: str):
    with transaction(immediate=True) as connection:
        row = connection.execute(
            "SELECT image_url FROM products WHERE id = ? AND farmer_id = ?",
            (product_id, farmer_id),
        ).fetchone()
        if row is None:
            raise MarketplaceError(404, "Product not found.")
        old_image = row["image_url"]
        connection.execute(
            "UPDATE products SET image_url = ?, updated_at = ? WHERE id = ? AND farmer_id = ?",
            (image_ref, _now(), product_id, farmer_id),
        )
        updated = connection.execute(
            f"{PRODUCT_SELECT} WHERE p.id = ? AND p.farmer_id = ?",
            (product_id, farmer_id),
        ).fetchone()
        return _product(updated), old_image
