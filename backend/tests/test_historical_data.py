import pytest
from fastapi.testclient import TestClient

from app.database import connect, init_db
from app.main import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("AGRIFAIR_DATABASE_PATH", str(tmp_path / "history-test.db"))
    monkeypatch.setenv("AGRIFAIR_UPLOAD_DIR", str(tmp_path / "uploads"))
    with TestClient(app) as test_client:
        yield test_client


def farmer(client):
    response = client.post("/api/auth/register/farmer", json={
        "name": "History Farmer", "email": "history-farmer@example.test",
        "phone": "9876543210", "password": "LongTestPassword!1",
        "location": "Kolar, Karnataka",
    })
    assert response.status_code == 201, response.text


def test_historical_summary_handles_empty_frames_and_keeps_deduplication(monkeypatch):
    from app.services import historical_data

    columns = ["state", "district", "market", "commodity", "variety", "grade", "arrival_date", "modal_price"]
    row = ["Karnataka", "Kolar", "Kolar APMC", "Tomato", "Local", "A", "2025-01-02", 3000.0]
    empty = historical_data.pd.DataFrame(columns=columns)
    one = historical_data.pd.DataFrame([row], columns=columns)

    monkeypatch.setattr(historical_data, "load_processed_history", lambda: empty.copy())
    monkeypatch.setattr(historical_data, "_uploaded_frame", lambda: empty.copy())
    assert historical_data.historical_summary()["usable_records"] == 0
    assert historical_data.historical_options()["crops"] == []
    assert historical_data.historical_prices()["records"] == []

    monkeypatch.setattr(historical_data, "load_processed_history", lambda: one.copy())
    assert historical_data.historical_summary()["usable_records"] == 1

    monkeypatch.setattr(historical_data, "load_processed_history", lambda: empty.copy())
    monkeypatch.setattr(historical_data, "_uploaded_frame", lambda: one.copy())
    assert historical_data.historical_summary()["usable_records"] == 1

    monkeypatch.setattr(historical_data, "load_processed_history", lambda: one.copy())
    monkeypatch.setattr(historical_data, "_uploaded_frame", lambda: one.copy())
    result = historical_data.historical_summary()
    assert result["usable_records"] == result["uploaded_records"] == 1


def test_demo_farmers_seed_once_and_are_marked(client):
    first = client.get("/api/products").json()["products"]
    names = {item["crop"] for item in first}
    assert {"Tomato", "Onion", "Potato", "Green Chilli", "Brinjal", "Beans", "Banana", "Mango"}.issubset(names)
    assert all(item["is_demo"] for item in first)
    assert all(item["farmer"].startswith("DEMO") for item in first)
    assert all(item["farmer_contact"].endswith("@agrifair.local") for item in first)
    count = len(first)
    init_db()
    second = client.get("/api/products").json()["products"]
    assert len(second) == count
    login = client.post("/api/auth/login/farmer", json={
        "email": "demo.ravi@agrifair.local", "password": "AgriFairDemo!2026",
    })
    assert login.status_code == 200, login.text
    assert login.json()["user"]["is_demo"] is True
    dashboard = client.get("/api/farmer/summary")
    assert dashboard.status_code == 200, dashboard.text
    assert dashboard.json()["available_listings"] == 3
    assert dashboard.json()["total_inventory_kg"] == 195
    demo_products = client.get("/api/farmer/products").json()["products"]
    assert len(demo_products) == 3
    assert all(product["is_demo"] for product in demo_products)
    farm_profile = client.get("/api/farmer/farm-profile")
    assert farm_profile.status_code == 200, farm_profile.text
    assert farm_profile.json()["farm"]["farm_name"] == "Ravi Demo Farm"
    assert farm_profile.json()["farm"]["cover_image"]
    client.post("/api/auth/logout")
    buyer = client.post("/api/auth/register/buyer", json={
        "name": "Demo Buyer Test", "email": "buyer-demo-test@example.test",
        "phone": "9876543212", "password": "LongTestPassword!2",
        "delivery_address": "21 Market Road, Kolar",
    })
    assert buyer.status_code == 201, buyer.text
    tomato = next(item for item in second if item["crop"] == "Tomato")
    assert client.post("/api/cart/items", json={"product_id": tomato["id"], "quantity_kg": 1}).status_code == 200
    assert client.get("/api/cart").json()["items"][0]["is_demo"] is True
    order = client.post("/api/orders", json={"delivery_address": "21 Market Road, Kolar"})
    assert order.status_code == 201, order.text
    assert order.json()["farmer_orders"][0]["items"][0]["is_demo"] is True


def test_historical_csv_upload_is_validated_deduplicated_and_queryable(client):
    farmer(client)
    content = (
        "state,district,market,commodity,variety,grade,arrival_date,Modal_x0020_Price\n"
        "Karnataka,Demo District,Demo APMC,Demo Tomato,Local,A,2099-01-02,3000\n"
        "Karnataka,Demo District,Demo APMC,Demo Tomato,Local,A,2099-01-02,3000\n"
    ).encode()
    uploaded = client.post("/api/historical/upload", data={"price_unit": "INR_PER_QUINTAL"}, files={"file": ("demo-history.csv", content, "text/csv")})
    assert uploaded.status_code == 200, uploaded.text
    assert uploaded.json()["rows_read"] == 2
    assert uploaded.json()["records_imported"] == 1
    assert uploaded.json()["duplicate_records_skipped"] == 1

    repeated = client.post("/api/historical/upload", data={"price_unit": "INR_PER_QUINTAL"}, files={"file": ("demo-history.csv", content, "text/csv")})
    assert repeated.status_code == 200, repeated.text
    assert repeated.json()["records_imported"] == 0
    assert repeated.json()["duplicate_records_skipped"] == 2

    series = client.get("/api/historical/prices", params={
        "crop": "Demo Tomato", "district": "Demo District", "market": "Demo APMC",
        "from_date": "2099-01-01", "to_date": "2099-01-31",
    })
    assert series.status_code == 200, series.text
    assert series.json()["records"] == [{
        "date": "2099-01-02", "actual_price_per_kg": 30.0,
        "low_price_per_kg": 30.0, "high_price_per_kg": 30.0, "observations": 1,
    }]
    options = client.get("/api/historical/options", params={"crop": "Demo Tomato", "district": "Demo District"})
    assert options.json()["markets"] == ["Demo APMC"]
    summary = client.get("/api/historical/summary")
    assert summary.status_code == 200, summary.text
    assert summary.json()["usable_records"] >= 614_957
    assert summary.json()["uploaded_records"] == 1
    with connect() as connection:
        assert connection.execute("SELECT COUNT(*) FROM historical_price_uploads").fetchone()[0] == 1


def test_invalid_csv_is_atomic_and_upload_is_farmer_only(client):
    assert client.post("/api/historical/upload", data={"price_unit": "INR_PER_QUINTAL"}, files={"file": ("bad.csv", b"wrong,columns\n1,2\n", "text/csv")}).status_code == 401
    farmer(client)
    invalid = b"crop,district,market,arrival_date,modal_price\nTomato,Kolar,Test APMC,not-a-date,0\n"
    response = client.post("/api/historical/upload", data={"price_unit": "INR_PER_QUINTAL"}, files={"file": ("bad.csv", invalid, "text/csv")})
    assert response.status_code == 422
    with connect() as connection:
        assert connection.execute("SELECT COUNT(*) FROM historical_price_uploads").fetchone()[0] == 0
    bad_type = client.post("/api/historical/upload", data={"price_unit": "INR_PER_QUINTAL"}, files={"file": ("history.txt", b"a,b", "text/plain")})
    assert bad_type.status_code == 422
