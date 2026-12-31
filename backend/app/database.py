"""SQLite persistence for AgriFair's marketplace accounts and orders."""

from contextlib import contextmanager
import os
from pathlib import Path
import sqlite3


BACKEND_DIR = Path(__file__).resolve().parents[1]
DEFAULT_DATABASE_PATH = BACKEND_DIR / "data" / "agrifair.db"


class ClosingConnection(sqlite3.Connection):
    def __exit__(self, exception_type, exception, traceback):
        try:
            return super().__exit__(exception_type, exception, traceback)
        finally:
            self.close()


def database_path() -> Path:
    return Path(os.environ.get("AGRIFAIR_DATABASE_PATH", DEFAULT_DATABASE_PATH))


def connect() -> sqlite3.Connection:
    path = database_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(
        path, timeout=20, isolation_level=None, factory=ClosingConnection
    )
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA busy_timeout = 20000")
    return connection


def init_db() -> None:
    with connect() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                phone TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('farmer', 'buyer')),
                location TEXT,
                delivery_address TEXT,
                is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                role TEXT NOT NULL CHECK (role IN ('farmer', 'buyer')),
                expires_at INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);

            CREATE TABLE IF NOT EXISTS products (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                crop TEXT NOT NULL,
                category TEXT NOT NULL,
                grade TEXT NOT NULL DEFAULT '',
                description TEXT NOT NULL DEFAULT '',
                price_per_kg REAL NOT NULL CHECK (price_per_kg > 0),
                quantity_kg REAL NOT NULL CHECK (quantity_kg >= 0),
                image_url TEXT,
                location TEXT NOT NULL,
                market TEXT NOT NULL DEFAULT '',
                available INTEGER NOT NULL DEFAULT 1 CHECK (available IN (0, 1)),
                is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE INDEX IF NOT EXISTS idx_products_marketplace
                ON products(available, category, crop, location, price_per_kg);
            CREATE INDEX IF NOT EXISTS idx_products_farmer ON products(farmer_id);

            CREATE TABLE IF NOT EXISTS farm_profiles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                farmer_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
                farm_name TEXT NOT NULL,
                village TEXT NOT NULL,
                district TEXT NOT NULL,
                state TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                crops_json TEXT NOT NULL DEFAULT '[]',
                practices TEXT NOT NULL DEFAULT '',
                cover_image TEXT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_farm_profiles_location
                ON farm_profiles(state, district, village);

            CREATE TABLE IF NOT EXISTS farm_photos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                farm_id INTEGER NOT NULL REFERENCES farm_profiles(id) ON DELETE CASCADE,
                image_path TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_farm_photos_farm
                ON farm_photos(farm_id, id);

            CREATE TABLE IF NOT EXISTS cart_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
                quantity_kg REAL NOT NULL CHECK (quantity_kg > 0),
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE (buyer_id, product_id)
            );

            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_code TEXT NOT NULL UNIQUE,
                buyer_id INTEGER NOT NULL REFERENCES users(id),
                delivery_address TEXT NOT NULL,
                payment_method TEXT NOT NULL CHECK (payment_method IN ('COD_DEMO', 'DEMO')),
                status TEXT NOT NULL DEFAULT 'Pending',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders(buyer_id, created_at);

            CREATE TABLE IF NOT EXISTS farmer_orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
                farmer_id INTEGER NOT NULL REFERENCES users(id),
                status TEXT NOT NULL DEFAULT 'Pending',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE (order_id, farmer_id)
            );
            CREATE INDEX IF NOT EXISTS idx_farmer_orders_owner
                ON farmer_orders(farmer_id, created_at);

            CREATE TABLE IF NOT EXISTS order_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                farmer_order_id INTEGER NOT NULL REFERENCES farmer_orders(id) ON DELETE CASCADE,
                product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
                product_name TEXT NOT NULL,
                crop TEXT NOT NULL,
                category TEXT NOT NULL,
                grade TEXT NOT NULL DEFAULT '',
                is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
                location TEXT NOT NULL,
                quantity_kg REAL NOT NULL CHECK (quantity_kg > 0),
                price_at_purchase REAL NOT NULL CHECK (price_at_purchase > 0),
                line_total REAL NOT NULL CHECK (line_total > 0)
            );
            CREATE INDEX IF NOT EXISTS idx_order_items_farmer_order
                ON order_items(farmer_order_id);

            CREATE TABLE IF NOT EXISTS historical_price_uploads (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                state TEXT NOT NULL DEFAULT 'Karnataka',
                district TEXT NOT NULL,
                market TEXT NOT NULL,
                commodity TEXT NOT NULL,
                variety TEXT NOT NULL DEFAULT 'Unknown',
                grade TEXT NOT NULL DEFAULT 'Unknown',
                arrival_date TEXT NOT NULL,
                modal_price REAL NOT NULL CHECK (modal_price > 0),
                uploaded_by INTEGER NOT NULL REFERENCES users(id),
                source_filename TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE (state, district, market, commodity, variety, grade, arrival_date, modal_price)
            );
            CREATE INDEX IF NOT EXISTS idx_historical_upload_filter
                ON historical_price_uploads(commodity, district, market, arrival_date);
            """
        )

        # Keep existing local marketplace databases usable when new optional
        # listing details are added. These additive columns preserve all rows.
        for table_name in ("products", "order_items"):
            columns = {
                row["name"]
                for row in connection.execute(f"PRAGMA table_info({table_name})")
            }
            if "grade" not in columns:
                connection.execute(
                    f"ALTER TABLE {table_name} ADD COLUMN grade TEXT NOT NULL DEFAULT ''"
                )

        for table_name in ("users", "products", "order_items"):
            columns = {
                row["name"]
                for row in connection.execute(f"PRAGMA table_info({table_name})")
            }
            if "is_demo" not in columns:
                connection.execute(
                    f"ALTER TABLE {table_name} ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0"
                )

        # Seed only missing demo identities/listings. Existing accounts and
        # products are never edited, and the stable demo key prevents restart duplicates.
        from app.services.demo_data import seed_demo_data
        seed_demo_data(connection)


@contextmanager
def transaction(immediate: bool = False):
    connection = connect()
    try:
        connection.execute("BEGIN IMMEDIATE" if immediate else "BEGIN")
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()
