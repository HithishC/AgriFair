# AgriFair

AgriFair is a demonstration farmer-to-consumer marketplace with a market-price benchmark. The marketplace listings, farmer dashboard, and checkout are demo flows. The price benchmark is powered by a trained Random Forest V2 model and historical Karnataka mandi observations.

## Project structure

- `frontend/`: React 18 and Vite interface, including the historical price chart (Recharts).
- `backend/`: FastAPI REST API, model inference, and market-data processing scripts.
- `backend/data/processed/karnataka_vegetable_inference_history.csv`: market history used by the API.
- `backend/models/karnataka_price_model_v2.joblib`: trained Random Forest V2 artifact.
- `backend/models/training_metrics_v2.json`: saved validation and 2026 test metrics.

## Model and data limitations

Random Forest V2 was trained using observations from 2022 through 2025. Its saved 2026 test results do **not** outperform the last-observed-price baseline (MAE 336.83 vs 305.36 INR/quintal; SMAPE 17.43% vs 15.59%). Treat the model as experimental market context, not as a guaranteed fair price or a recommendation.

The project includes historical mandi records downloaded from the Hugging Face dataset `DHIVAKARNAIDUSUNKARI/mandi-india-daily-prices-2001-2026` and a separate data.gov.in mandi resource (`9ef84268-d588-465a-a308-a864a43d0070`). The included prepared history is a local snapshot and may be incomplete, delayed, duplicated across reporting sources, or inconsistent in market names and price units. The model assumes source prices are INR per quintal and converts them to INR/kg by dividing by 100. Mandi wholesale prices are not retail prices.

Historical prediction is experimental. The model was fit through 2025, so the API rejects replay dates through 2025-12-31 to avoid presenting predictions from a model trained on future observations. For later dates, each chart prediction uses only records strictly before that target date. The selected date's actual price is shown separately when the dataset contains it; it is never used to generate that date's prediction. Historical replay is not an independently validated backtest.

## Run the backend

Python 3.10 or newer is recommended.

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

The API is available at `http://127.0.0.1:8000`; interactive API docs are at `http://127.0.0.1:8000/docs`.

## Run the frontend

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Vite prints the local frontend URL. By default, the frontend calls `http://127.0.0.1:8000/api`. To use a different backend, set `VITE_API_BASE_URL` (see `frontend/.env.example`) before starting or building the frontend.

## API endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/` | Health and model summary |
| `GET` | `/api/products` | Static demonstration marketplace listings |
| `GET` | `/api/ml/options` | Supported crops and cascading district, market, variety, and grade options |
| `POST` | `/api/ml/reload-history` | Clear and reload the in-memory historical data cache |
| `POST` | `/api/prices/fairness-check` | Compare a listed price with the model benchmark and return thresholds/status |
| `POST` | `/api/ml/historical-prediction` | Experimental past-date prediction and walk-forward chart series |

The POST request schemas and example payloads are documented in `/docs`.
