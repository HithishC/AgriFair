"""Integration checks for the persistent two-role trade flows."""

from io import BytesIO

from PIL import Image
import pytest
from fastapi.testclient import TestClient

from app.database import connect
from app.main import app
from app.services import ml_price_model


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("AGRIFAIR_DATABASE_PATH", str(tmp_path / "test.sqlite3"))
    monkeypatch.setenv("AGRIFAIR_UPLOAD_DIR", str(tmp_path / "uploads"))
    monkeypatch.setenv("AGRIFAIR_SECRET_KEY", "test-only-" + str(tmp_path))
    with TestClient(app) as test_client:
        yield test_client


def register_farmer(client, email):
    response = client.post("/api/auth/register/farmer", json={
        "name": "Farmer " + email.split("@")[0], "email": email,
        "phone": "+91 9876543210", "password": "secure-test-password",
        "location": "Kolar, Karnataka",
    })
    assert response.status_code == 201, response.text
    return response.json()["user"]


def register_buyer(client, email):
    response = client.post("/api/auth/register/buyer", json={
        "name": "Buyer " + email.split("@")[0], "email": email,
        "phone": "+91 9876543211", "password": "secure-test-password",
        "delivery_address": "12 Market Road, Bengaluru",
    })
    assert response.status_code == 201, response.text
    return response.json()["user"]


def product(client, name="Fresh Tomato", quantity=12, crop="Tomato", grade="A - Premium"):
    response = client.post("/api/farmer/products", json={
        "name": name, "crop": crop, "category": "Vegetables",
        "grade": grade,
        "description": "Fresh local produce", "price_per_kg": 26.5,
        "quantity_kg": quantity, "location": "Kolar, Karnataka",
        "market": "Bangarpet APMC",
    })
    assert response.status_code == 201, response.text
    return response.json()


def sign_in(client, role, email):
    response = client.post(f"/api/auth/login/{role}", json={
        "email": email, "password": "secure-test-password",
    })
    assert response.status_code == 200, response.text
    return response.json()["user"]


def image_file(image_format="PNG", color="green"):
    output = BytesIO()
    Image.new("RGB", (48, 32), color=color).save(output, format=image_format)
    suffix, content_type = {
        "PNG": ("png", "image/png"),
        "JPEG": ("jpg", "image/jpeg"),
        "WEBP": ("webp", "image/webp"),
    }[image_format]
    return (f"farm.{suffix}", output.getvalue(), content_type)


def test_registration_login_duplicates_and_role_boundaries(client):
    mismatched_registration_fields = client.post("/api/auth/register/farmer", json={
        "name": "Farmer Extra", "email": "extra@example.test", "phone": "+91 9876543210",
        "password": "secure-test-password", "location": "Kolar",
        "delivery_address": "",
    })
    assert mismatched_registration_fields.status_code == 422
    farmer = register_farmer(client, "farmer@example.test")
    assert farmer["role"] == "farmer"
    assert client.get("/api/cart").status_code == 403
    assert client.post("/api/auth/register/farmer", json={
        "name": "Other Farmer", "email": "farmer@example.test", "phone": "9876543210",
        "password": "another-secure-password", "location": "Mysuru",
    }).status_code == 409
    assert client.post("/api/auth/login/farmer", json={
        "email": "farmer@example.test", "password": "invalid-password",
    }).status_code == 401
    assert client.post("/api/auth/login/buyer", json={
        "email": "farmer@example.test", "password": "secure-test-password",
    }).status_code == 401
    client.post("/api/auth/logout")
    register_buyer(client, "buyer@example.test")
    assert client.get("/api/farmer/products").status_code == 403
    assert client.post("/api/farmer/products", json={}).status_code == 403


def test_role_sessions_persist_restore_and_revoke_with_cookie_and_cors(client):
    origin = "http://localhost:5173"
    for role, email, register in (
        ("farmer", "session-farmer@example.test", register_farmer),
        ("buyer", "session-buyer@example.test", register_buyer),
    ):
        register(client, email)
        client.post("/api/auth/logout")
        response = client.post(
            f"/api/auth/login/{role}",
            json={"email": email, "password": "secure-test-password"},
            headers={"Origin": origin},
        )
        assert response.status_code == 200, response.text
        cookie = response.headers["set-cookie"].lower()
        assert "agrifair_session=" in cookie
        assert "httponly" in cookie and "samesite=lax" in cookie
        assert "path=/" in cookie and "max-age=43200" in cookie
        assert "domain=" not in cookie
        assert response.headers["access-control-allow-origin"] == origin
        assert response.headers["access-control-allow-credentials"] == "true"

        # Multiple protected requests model startup restoration and refreshes;
        # the TestClient cookie jar carries the HttpOnly session automatically.
        for _ in range(2):
            current = client.get("/api/auth/me")
            assert current.status_code == 200
            assert current.json()["user"]["role"] == role
        assert client.get("/api/products").status_code == 200
        assert client.get("/api/orders" if role == "buyer" else "/api/farmer/orders").status_code == 200

        wrong_role_path = "/api/farmer/summary" if role == "buyer" else "/api/cart"
        assert client.get(wrong_role_path).status_code == 403
        logged_out = client.post("/api/auth/logout")
        deleted_cookie = logged_out.headers["set-cookie"].lower()
        assert "agrifair_session=" in deleted_cookie and "max-age=0" in deleted_cookie
        assert client.get("/api/auth/me").status_code == 401

    client.cookies.set("agrifair_session", "invalid-session-value")
    assert client.get("/api/auth/me").status_code == 401


def test_listing_cart_checkout_stock_orders_and_status(client):
    register_farmer(client, "farmer@example.test")
    listing = product(client, quantity=7)
    client.post("/api/auth/logout")
    register_buyer(client, "buyer@example.test")
    products = client.get("/api/products").json()["products"]
    assert any(item["id"] == listing["id"] for item in products)
    assert listing["grade"] == "A - Premium"
    assert client.post("/api/cart/items", json={"product_id": listing["id"], "quantity_kg": 8}).status_code == 409
    assert client.post("/api/cart/items", json={"product_id": listing["id"], "quantity_kg": 3}).status_code == 200
    assert client.get("/api/cart").json()["items"][0]["grade"] == "A - Premium"
    assert client.get("/api/cart").json()["items"][0]["quantity_kg"] == 3
    updated_cart = client.put(f"/api/cart/items/{listing['id']}", json={"quantity_kg": 4})
    assert updated_cart.status_code == 200, updated_cart.text
    assert client.get("/api/cart").json()["items"][0]["quantity_kg"] == 4
    assert client.delete(f"/api/cart/items/{listing['id']}").status_code == 200
    assert client.get("/api/cart").json()["items"] == []
    assert client.post("/api/cart/items", json={"product_id": listing["id"], "quantity_kg": 3}).status_code == 200
    order = client.post("/api/orders", json={"delivery_address": "44 Buyer Street, Bengaluru"})
    assert order.status_code == 201, order.text
    created = order.json()
    assert created["order_code"].startswith("AF-")
    assert created["subtotal"] == pytest.approx(79.5)
    assert created["farmer_orders"][0]["status"] == "Pending"
    assert created["farmer_orders"][0]["items"][0]["grade"] == "A - Premium"
    client.post("/api/auth/logout")
    sign_in(client, "farmer", "farmer@example.test")
    assert client.get("/api/farmer/products").json()["products"][0]["quantity_kg"] == 4
    incoming = client.get("/api/farmer/orders").json()["orders"]
    assert len(incoming) == 1
    farmer_order_id = incoming[0]["id"]
    assert client.patch(f"/api/farmer/orders/{farmer_order_id}/status", json={"status": "Accepted"}).status_code == 200
    assert client.patch(f"/api/farmer/orders/{farmer_order_id}/status", json={"status": "Shipped"}).status_code == 409
    client.post("/api/auth/logout")
    client.post("/api/auth/login/buyer", json={"email": "buyer@example.test", "password": "secure-test-password"})
    buyer_orders = client.get("/api/orders").json()["orders"]
    assert buyer_orders[0]["farmer_orders"][0]["status"] == "Accepted"
    client.post("/api/auth/logout")
    register_buyer(client, "otherbuyer@example.test")
    assert client.get(f"/api/orders/{created['order_code']}").status_code == 404


def test_marketplace_returns_sample_products_from_live_api(client):
    register_farmer(client, "marketplace-samples@example.test")
    created = product(client, "Fresh Tomatoes", crop="Tomato")
    product(client, "Green Chilli", crop="Green Chilli")
    product(client, "Fresh Beans", crop="Beans", grade="")
    response = client.get("/api/products")
    assert response.status_code == 200
    listed = {item["name"]: item for item in response.json()["products"]}
    assert {"Fresh Tomatoes", "Green Chilli", "Fresh Beans"}.issubset(listed)
    assert created["price_per_kg"] == 26.5
    assert created["grade"] == "A - Premium"
    assert listed["Fresh Tomatoes"]["is_demo"] is True
    fruits = client.get("/api/products", params={"category": "Fruits"}).json()["products"]
    assert {item["crop"] for item in fruits}.issuperset({"Banana", "Mango"})
    by_quantity = client.get("/api/products", params={"sort": "quantity_desc"}).json()["products"]
    assert by_quantity[0]["quantity_kg"] >= by_quantity[-1]["quantity_kg"]


def test_farmer_dashboard_summary_category_normalization_and_mandi_insights(client):
    register_farmer(client, "dashboard-farmer@example.test")
    empty = client.get("/api/farmer/summary")
    assert empty.status_code == 200
    assert empty.json() == {
        "total_listings": 0,
        "available_listings": 0,
        "total_inventory_kg": 0,
        "total_orders": 0,
        "pending_orders": 0,
        "completed_orders": 0,
        "completed_sales": 0,
    }

    listing = product(client, "Dashboard Tomato", 9)
    with connect() as connection:
        connection.execute("UPDATE products SET category = 'Vegetable' WHERE id = ?", (listing["id"],))
    farmer_products = client.get("/api/farmer/products").json()["products"]
    normalized = next(item for item in farmer_products if item["id"] == listing["id"])
    assert normalized["category"] == "Vegetables"
    assert normalized["price_per_kg"] == 26.5
    assert normalized["quantity_kg"] == 9
    assert normalized["created_at"]
    public_vegetables = client.get("/api/products", params={"category": "Vegetables"})
    assert public_vegetables.status_code == 200
    assert any(item["id"] == listing["id"] for item in public_vegetables.json()["products"])

    summary = client.get("/api/farmer/summary").json()
    assert summary["total_listings"] == 1
    assert summary["available_listings"] == 1
    assert summary["total_inventory_kg"] == 9
    assert summary["pending_orders"] == summary["completed_orders"] == 0
    insights = client.get("/api/farmer/market-insights")
    assert insights.status_code == 200, insights.text
    insight_data = insights.json()
    assert insight_data["reference_only"] is True
    assert insight_data["price_unit"] == "INR/kg"
    assert isinstance(insight_data["observations"], list)
    assert client.post("/api/auth/logout").status_code == 200
    register_buyer(client, "dashboard-buyer@example.test")
    assert client.post("/api/cart/items", json={"product_id": listing["id"], "quantity_kg": 2}).status_code == 200
    checkout = client.post("/api/orders", json={"delivery_address": "45 Buyer Street, Bengaluru"})
    assert checkout.status_code == 201, checkout.text
    assert client.post("/api/auth/logout").status_code == 200
    sign_in(client, "farmer", "dashboard-farmer@example.test")
    incoming = client.get("/api/farmer/orders").json()["orders"]
    assert len(incoming) == 1 and incoming[0]["status"] == "Pending"
    pending_summary = client.get("/api/farmer/summary").json()
    assert pending_summary["pending_orders"] == 1
    assert pending_summary["completed_orders"] == 0
    assert pending_summary["total_inventory_kg"] == 7
    order_id = incoming[0]["id"]
    for status in ("Accepted", "Processing", "Shipped", "Delivered"):
        updated = client.patch(f"/api/farmer/orders/{order_id}/status", json={"status": status})
        assert updated.status_code == 200, updated.text
    completed_summary = client.get("/api/farmer/summary").json()
    assert completed_summary["pending_orders"] == 0
    assert completed_summary["completed_orders"] == 1
    assert completed_summary["completed_sales"] == pytest.approx(53.0)
    assert client.post("/api/auth/logout").status_code == 200
    register_buyer(client, "dashboard-buyer-2@example.test")
    assert client.get("/api/farmer/summary").status_code == 403
    assert client.get("/api/farmer/market-insights").status_code == 403


def test_farmer_listing_ownership_split_orders_and_rejection_restores_stock(client):
    register_farmer(client, "farmer1@example.test")
    first = product(client, "Tomato One", 10)
    client.post("/api/auth/logout")
    register_farmer(client, "farmer2@example.test")
    second = product(client, "Tomato Two", 10)
    assert client.patch(f"/api/farmer/products/{first['id']}", json={"price_per_kg": 99}).status_code == 404
    assert client.delete(f"/api/farmer/products/{first['id']}").status_code == 404
    client.post("/api/auth/logout")
    register_buyer(client, "buyer@example.test")
    client.post("/api/cart/items", json={"product_id": first["id"], "quantity_kg": 2})
    client.post("/api/cart/items", json={"product_id": second["id"], "quantity_kg": 1})
    placed = client.post("/api/orders", json={"delivery_address": "44 Buyer Street, Bengaluru"})
    assert placed.status_code == 201
    assert len(placed.json()["farmer_orders"]) == 2
    client.post("/api/auth/logout")
    sign_in(client, "farmer", "farmer1@example.test")
    order_id = client.get("/api/farmer/orders").json()["orders"][0]["id"]
    assert client.patch(f"/api/farmer/orders/{order_id}/status", json={"status": "Rejected"}).status_code == 200
    assert any(p["id"] == first["id"] and p["quantity_kg"] == 10
               for p in client.get("/api/farmer/products").json()["products"])


def test_checkout_rechecks_stock_and_rolls_back_without_partial_order(client):
    register_farmer(client, "farmer@example.test")
    listing = product(client, quantity=5)
    client.post("/api/auth/logout")
    register_buyer(client, "buyer-one@example.test")
    assert client.post("/api/cart/items", json={"product_id": listing["id"], "quantity_kg": 5}).status_code == 200
    client.post("/api/auth/logout")
    register_buyer(client, "buyer-two@example.test")
    assert client.post("/api/cart/items", json={"product_id": listing["id"], "quantity_kg": 5}).status_code == 200
    client.post("/api/auth/logout")
    sign_in(client, "buyer", "buyer-one@example.test")
    placed = client.post("/api/orders", json={"delivery_address": "44 Buyer Street, Bengaluru"})
    assert placed.status_code == 201
    client.post("/api/auth/logout")
    sign_in(client, "buyer", "buyer-two@example.test")
    failed = client.post("/api/orders", json={"delivery_address": "45 Buyer Street, Bengaluru"})
    assert failed.status_code == 409
    assert client.get("/api/orders").json()["orders"] == []
    client.post("/api/auth/logout")
    sign_in(client, "farmer", "farmer@example.test")
    available = client.get("/api/farmer/products").json()["products"]
    assert available[0]["quantity_kg"] == 0


def test_ml_health_and_existing_price_routes_remain_available(client):
    register_farmer(client, "mlfarmer@example.test")
    assert client.get("/").json()["status"] == "running"
    options = client.get("/api/ml/options").json()
    assert {"Tomato", "Onion", "Potato", "Brinjal", "Green Chilli"}.issubset(set(options["supported_crops"]))
    for crop_name in ("Tomato", "Onion", "Potato", "Brinjal", "Green Chilli"):
        crop_options = client.get("/api/ml/options", params={"crop": crop_name})
        assert crop_options.status_code == 200, crop_options.text
        assert crop_options.json()["districts"]
    crop_name = options["supported_crops"][0]
    districts = client.get("/api/ml/options", params={"crop": crop_name}).json()["districts"]
    district_name = districts[0]
    markets = client.get("/api/ml/options", params={"crop": crop_name, "district": district_name}).json()["markets"]
    market_name = markets[0]
    varieties = client.get("/api/ml/options", params={"crop": crop_name, "district": district_name, "market": market_name}).json()["varieties"]
    variety_name = varieties[0]
    grades = client.get("/api/ml/options", params={"crop": crop_name, "district": district_name, "market": market_name, "variety": variety_name}).json()["grades"]
    assert grades
    payload = {
        "crop": "Tomato", "location": "Kolar", "listed_price": 24,
        "district": "Kolar", "market": "Bangarpet APMC", "variety": "Tomato", "grade": "Local",
    }
    fairness = client.post("/api/prices/fairness-check", json=payload)
    assert fairness.status_code == 200, fairness.text
    assert fairness.json().get("status") in {"FAIR", "OVERPRICED", "UNDERPRICED", "UNAVAILABLE"}
    reference = fairness.json().get("reference_price_per_kg")
    if reference:
        payload["listed_price"] = reference
        assert client.post("/api/prices/fairness-check", json=payload).json()["status"] == "FAIR"
        payload["listed_price"] = 0.01
        assert client.post("/api/prices/fairness-check", json=payload).json()["status"] == "UNDERPRICED"
        payload["listed_price"] = 100_000
        assert client.post("/api/prices/fairness-check", json=payload).json()["status"] == "OVERPRICED"
    unavailable = dict(payload, crop="Yam")
    assert client.post("/api/prices/fairness-check", json=unavailable).status_code == 422
    stale = client.post("/api/prices/fairness-check", json={
        "crop": "Brinjal", "location": "Chikmagalur", "listed_price": 24,
        "district": "Chikmagalur", "market": "Chikkamagalore",
        "variety": "Other", "grade": "FAQ",
    })
    assert stale.status_code == 422


def test_buyer_and_guest_cannot_access_price_analysis_apis(client):
    fairness_payload = {
        "crop": "Tomato", "location": "Kolar", "listed_price": 24,
        "district": "Kolar", "market": "Bangarpet APMC", "variety": "Tomato", "grade": "Local",
    }
    assert client.get("/api/ml/options").status_code == 401
    assert client.post("/api/prices/fairness-check", json=fairness_payload).status_code == 401

    register_buyer(client, "analysisbuyer@example.test")
    assert client.get("/api/ml/options").status_code == 403
    assert client.post("/api/prices/fairness-check", json=fairness_payload).status_code == 403
    assert client.post("/api/ml/reload-history").status_code == 403


def test_fairness_handles_missing_model_and_keeps_marketplace_available(client, monkeypatch):
    register_farmer(client, "prediction-model-missing@example.test")
    def missing_model():
        raise FileNotFoundError("test model is missing")
    monkeypatch.setattr(ml_price_model, "load_model", missing_model)
    response = client.post("/api/prices/fairness-check", json={
        "crop": "Brinjal", "location": "Kolar", "listed_price": 24,
        "district": "Kolar", "market": "Bangarpet APMC",
        "variety": "Brinjal", "grade": "Local",
    })
    assert response.status_code == 422, response.text
    assert "price model is not available" in response.json()["detail"].lower()
    assert client.get("/api/products").status_code == 200


def test_farm_profile_gallery_upload_public_view_and_owner_permissions(client):
    register_farmer(client, "profile-farmer@example.test")
    assert client.get("/api/farmer/farm-profile").json() == {"farm": None}
    created = client.put("/api/farmer/farm-profile", json={
        "farm_name": "Kaveri Fields", "village": "Huliyurdurga", "district": "Tumakuru",
        "state": "Karnataka", "description": "Family run vegetable farm.",
        "crops_grown": ["Tomato", "Ragi", "Tomato"],
        "farming_practices": "Drip irrigation and compost.",
    })
    assert created.status_code == 200, created.text
    farm = created.json()["farm"]
    assert farm["crops_grown"] == ["Tomato", "Ragi"]
    assert farm["farmer_name"] == "Farmer profile-farmer"

    listing = product(client, "Kaveri Tomato", 5)
    uploaded_product = client.post(
        f"/api/farmer/products/{listing['id']}/image",
        files={"file": image_file("PNG")},
    )
    assert uploaded_product.status_code == 200, uploaded_product.text
    product_image = uploaded_product.json()["image_url"]
    assert product_image.startswith("/media/")
    served_product_image = client.get(f"/api{product_image}")
    assert served_product_image.status_code == 200
    assert served_product_image.headers["content-type"] == "image/webp"

    cover = client.post("/api/farmer/farm-profile/cover-image", files={"file": image_file("JPEG")})
    assert cover.status_code == 200, cover.text
    old_cover = cover.json()["image_url"]
    gallery = client.post("/api/farmer/farm-profile/photos", files={"file": image_file("WEBP", "blue")})
    assert gallery.status_code == 201, gallery.text
    photo_id = gallery.json()["id"]
    owned_photo = client.post("/api/farmer/farm-profile/photos", files={"file": image_file("PNG", "red")})
    assert owned_photo.status_code == 201, owned_photo.text
    owned_photo_id = owned_photo.json()["id"]

    listed_farms = client.get("/api/farms").json()["farms"]
    listed_farm = next(item for item in listed_farms if item["id"] == farm["id"])
    assert listed_farm["cover_image"] == old_cover
    public_farm = client.get(f"/api/farms/{farm['id']}")
    assert public_farm.status_code == 200
    details = public_farm.json()
    assert details["products"][0]["id"] == listing["id"]
    assert {photo["id"] for photo in details["photos"]} == {photo_id, owned_photo_id}

    replaced = client.post("/api/farmer/farm-profile/cover-image", files={"file": image_file("PNG", "yellow")})
    assert replaced.status_code == 200
    assert client.get(f"/api{old_cover}").status_code == 404
    assert client.delete(f"/api/farmer/farm-profile/photos/{photo_id}").status_code == 200
    assert client.delete("/api/farmer/farm-profile/cover-image").json() == {"deleted": True}

    client.post("/api/auth/logout")
    register_farmer(client, "other-profile-farmer@example.test")
    assert client.get("/api/farmer/farm-profile").json() == {"farm": None}
    assert client.delete(f"/api/farmer/farm-profile/photos/{owned_photo_id}").status_code == 404
    assert client.post(
        f"/api/farmer/products/{listing['id']}/image",
        files={"file": image_file("PNG")},
    ).status_code == 404
    assert client.get(f"/api/farms/{farm['id']}").status_code == 200

    client.post("/api/auth/logout")
    register_buyer(client, "farm-profile-buyer@example.test")
    assert client.get("/api/farms").status_code == 200
    assert client.put("/api/farmer/farm-profile", json={}).status_code == 403
    assert client.post("/api/farmer/farm-profile/photos", files={"file": image_file()}).status_code == 403


def test_image_upload_rejects_unsupported_and_oversized_files(client):
    register_farmer(client, "upload-validation@example.test")
    listing = product(client)
    bad_type = client.post(
        f"/api/farmer/products/{listing['id']}/image",
        files={"file": ("image.gif", b"GIF89a", "image/gif")},
    )
    assert bad_type.status_code == 415
    oversized = client.post(
        f"/api/farmer/products/{listing['id']}/image",
        files={"file": ("large.jpg", b"x" * (8 * 1024 * 1024 + 1), "image/jpeg")},
    )
    assert oversized.status_code == 413
    assert client.get("/api/farmer/products").json()["products"][0]["image_url"] is None
