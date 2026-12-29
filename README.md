# AgriFair

AgriFair combines a farmer marketplace with agricultural price fairness and historical mandi price analysis. The interface is a React 18/Vite application and the API is built with FastAPI. SQLite stores marketplace accounts, listings, carts, sessions, and orders. The existing Random Forest V2 model and historical price services remain available.

## Project structure

- `frontend/`: React and Vite application; Recharts displays historical price series.
- `backend/app/`: FastAPI endpoints, SQLite persistence, authentication, marketplace operations, and ML inference.
- `backend/data/processed/karnataka_vegetable_inference_history.csv`: historical mandi observations used by inference.
- `backend/models/karnataka_price_model_v2.joblib`: saved Random Forest V2 model artifact.
- `backend/models/training_metrics_v2.json`: saved validation and 2026 test metrics.
- Runtime marketplace data is created in `backend/data/agrifair.db`; the database is not a replacement for the existing CSV datasets or model artifacts.

## Model and data limitations

Random Forest V2 is experimental. It was trained using observations from 2022 through 2025. Its saved 2026 test results do **not** outperform the last-observed-price baseline (MAE 336.83 vs 305.36 INR/quintal; SMAPE 17.43% vs 15.59%). Treat model outputs as context, not a guaranteed fair price or a recommendation.

Included mandi records come from the Hugging Face dataset `DHIVAKARNAIDUSUNKARI/mandi-india-daily-prices-2001-2026` and a data.gov.in mandi resource (`9ef84268-d588-465a-a308-a864a43d0070`). The prepared local snapshot may be incomplete, delayed, duplicated across reporting sources, or inconsistent in market names and units. The model assumes source prices are INR per quintal and converts to INR/kg by dividing by 100. Wholesale mandi values are not retail prices.

Historical prediction is experimental. The model was fit through 2025, so the API rejects replay dates through 2025-12-31 to avoid using a model trained on future observations for those dates. For later target dates, chart predictions use only observations strictly before each date. Actual values are kept separate from predicted values; the selected date's actual is not a prediction input. Historical replay is not an independently validated backtest, and a prediction may be unavailable when there is not enough prior data.

## Run locally

Use Python 3.10+ and Node.js with npm. From the repository root, start the API:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

In a second terminal, start Vite using the same loopback host as the default API URL so the browser session cookie works:

```powershell
cd frontend
npm install
npm run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173`. The API is at `http://127.0.0.1:8000` and interactive API documentation is at `http://127.0.0.1:8000/docs`. To use another API address, configure `VITE_API_BASE_URL` before building/running the frontend (see `frontend/.env.example`). Set `AGRIFAIR_DATABASE_PATH` to choose another SQLite file. Database tables are created safely at API startup. The frontend sends same-origin style credentialed API requests; use matching host names for the UI and API during local development.

## Create accounts

There is no seeded or privileged demo account. From the app, select **Sign in**, choose **Create account**, then choose Farmer or Buyer and provide the required details. Registration creates the selected role and signs that user in. The backend enforces role access independently of the navigation. Account passwords are PBKDF2-SHA256 hashes; browser sessions use random, revocable, HttpOnly cookies stored as hashes in SQLite.

For the first farmer, register through the Farmer account form. The farmer can then create listings in Farmer Dashboard. Register a separate Buyer account to browse those live listings, add produce, and submit a demo Cash on Delivery order. Registration is open to both roles; the application does not currently have administrator approval or email verification.

## API routes

### Health, price analysis, and public marketplace

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/` | Health and model summary |
| `GET` | `/api/products` | Public available farmer listings; supports `q`, `category`, `location`, `min_price`, `max_price`, and `sort` filters |
| `GET` | `/api/products/{product_id}` | Public listing detail |
| `GET` | `/api/farms` | Public farm discovery cards |
| `GET` | `/api/farms/{farm_id}` | Public farm profile, gallery and active listings |
| `GET` | `/api/media/{filename}` | Public optimized uploaded image |
| `GET` | `/api/ml/options` | Farmer-only live options based on exact combinations with usable observations no more than 30 days old |
| `GET` | `/api/ml/historical-options` | Farmer-only cascading options from the full history; no live freshness filter |
| `POST` | `/api/ml/reload-history` | Farmer-only clear and reload of the in-memory historical data cache |
| `POST` | `/api/prices/fairness-check` | Farmer-only model reference price, observed mandi context, thresholds, and fairness status; unavailable combinations are rejected |
| `POST` | `/api/ml/historical-prediction` | Farmer-only experimental past-date prediction and walk-forward chart series |

### Accounts and sessions

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register/farmer` | Register farmer and sign in |
| `POST` | `/api/auth/register/buyer` | Register buyer and sign in |
| `POST` | `/api/auth/login/farmer` or `/api/auth/login/buyer` | Sign in to the selected role |
| `POST` | `/api/auth/logout` | Revoke current session |
| `GET`, `PATCH` | `/api/auth/me` | Read/update the current profile |

### Farmer inventory and orders (farmer role)

| Method | Path | Purpose |
| --- | --- | --- |
| `GET`, `POST` | `/api/farmer/products` | List own products or create a listing |
| `PATCH`, `DELETE` | `/api/farmer/products/{product_id}` | Edit or delete own listing |
| `POST` | `/api/farmer/products/{product_id}/image` | Upload/replace an owned listing photograph |
| `GET`, `PUT` | `/api/farmer/farm-profile` | Read, create or update the signed-in farmer's farm profile |
| `POST`, `DELETE` | `/api/farmer/farm-profile/cover-image` | Replace or remove the farm cover photograph |
| `POST` | `/api/farmer/farm-profile/photos` | Add a farm gallery photograph (up to 12) |
| `DELETE` | `/api/farmer/farm-profile/photos/{photo_id}` | Remove an owned farm gallery photograph |
| `GET` | `/api/farmer/summary` | Listing, order, and delivered sales summary |
| `GET` | `/api/farmer/orders` | Incoming farmer-specific orders |
| `PATCH` | `/api/farmer/orders/{farmer_order_id}/status` | Accept/reject and advance order status |

### Buyer cart and orders (buyer role)

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/cart` | Read persistent buyer cart |
| `POST` | `/api/cart/items` | Add a listing and quantity |
| `PUT`, `DELETE` | `/api/cart/items/{product_id}` | Update/remove a cart line |
| `POST` | `/api/orders` | Validate stock and create an order split by farmer |
| `GET` | `/api/orders` | Buyer order history |
| `GET` | `/api/orders/{order_code}` | Read one of the current buyer's orders |

Live fairness choices are derived from exact combinations in the loaded inference dataset. An option is offered only when its latest usable observation is before today's India-local date and no more than 30 days old, and the saved model returns a finite positive prediction for it. A submitted fairness combination is checked against that same eligible set. Historical replay options use the full inference history and retain separate target-date restrictions.

The order flow validates listing prices and quantities on the backend and reduces stock inside a SQLite write transaction. Each multi-farmer checkout has one buyer order and separate farmer order records. Status transitions are Pending → Accepted or Rejected, then Accepted → Processing → Shipped → Delivered. Rejection restores the reserved stock. Checkout currently offers only **Cash on Delivery (demo)**; no payment gateway or card collection is present.

Farm profiles and uploaded photo references are stored in SQLite. Upload bytes are validated as JPG/JPEG, PNG or WEBP, limited to 8 MB, normalized to WebP, and saved under `backend/data/uploads` by default. Set `AGRIFAIR_UPLOAD_DIR` to a persistent mounted directory in hosted deployments; set `AGRIFAIR_DATABASE_PATH` independently for the SQLite file.

## Tests and build

From `backend/`, run backend tests with `python -m pytest tests -q -p no:cacheprovider`. From `frontend/`, run the production build with `npm run build`.
