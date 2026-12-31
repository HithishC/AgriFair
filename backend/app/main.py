
from datetime import date, timedelta
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.database import init_db
from app.marketplace_api import farmer_user, router as marketplace_router
from app.services.ml_price_model import (
    MAX_HISTORY_AGE_DAYS,
    PRICE_DIVISOR,
    check_ml_fairness,
    get_supported_crops,
    get_ml_options,
    has_live_fairness_selection,
    load_history,
    today_in_india,
    _eligible_live_combinations,
)
from app.services import historical_data


@asynccontextmanager
async def lifespan(_app):
    init_db()
    yield


app = FastAPI(
    title="AgriFair API",
    version="0.4.0",
    description=(
        "AgriFair API with Random Forest V2 historical mandi "
        "benchmark-based fair price analysis and recorded historical prices."
    ),
    lifespan=lifespan,
)


app.include_router(marketplace_router)


@app.get("/api/farmer/market-insights")
def farmer_market_insights(_farmer=Depends(farmer_user)):
    """Return recent mandi references for dashboard context, never farmer sales."""
    as_of = today_in_india()
    history = load_history()
    eligible = history[
        (history["arrival_date"].dt.date <= as_of)
        & (history["arrival_date"].dt.date >= as_of - timedelta(days=MAX_HISTORY_AGE_DAYS))
    ]
    observations = []
    for crop, group in eligible.groupby("commodity", sort=True):
        latest_date = group["arrival_date"].max()
        row = group[group["arrival_date"] == latest_date].sort_values(
            ["district", "market"], kind="stable"
        ).iloc[0]
        observations.append({
            "crop": crop,
            "district": row["district"],
            "market": row["market"],
            "observation_date": latest_date.date().isoformat(),
            "modal_price_per_kg": round(float(row["modal_price"]) / PRICE_DIVISOR, 2),
        })
    return {
        "as_of_date": as_of.isoformat(),
        "maximum_observation_age_days": MAX_HISTORY_AGE_DAYS,
        "source": "Karnataka vegetable mandi inference history",
        "price_unit": "INR/kg",
        "reference_only": True,
        "observations": observations,
    }


# --------------------------------------------------
# CORS
# --------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# REQUEST MODELS
# --------------------------------------------------

class FairnessRequest(BaseModel):
    crop: str = Field(min_length=1, max_length=80)
    location: str = Field(min_length=1, max_length=100)
    listed_price: float = Field(gt=0)
    unit: Literal["kg"] = "kg"

    district: str | None = None
    market: str | None = None
    variety: str | None = None
    grade: str | None = None


# --------------------------------------------------
# ROOT / HEALTH CHECK
# --------------------------------------------------

@app.get("/")
def root():
    return {
        "app": "AgriFair",
        "status": "running",
        "price_model": "Random Forest V2",
        "supported_crops": get_supported_crops(),
        "data_mode": "Historical Karnataka ML dataset",
        "historical_prices": True,
    }


@app.get("/api/historical/summary")
def historical_data_summary():
    try:
        return historical_data.historical_summary()
    except (OSError, ValueError) as error:
        raise HTTPException(status_code=503, detail=f"Historical data is unavailable: {error}") from error


@app.get("/api/historical/options")
def historical_data_options(crop: str | None = None, district: str | None = None):
    try:
        return historical_data.historical_options(crop=crop, district=district)
    except (OSError, ValueError) as error:
        raise HTTPException(status_code=503, detail=f"Historical data is unavailable: {error}") from error


@app.get("/api/historical/prices")
def historical_price_series(
    crop: str | None = Query(default=None, max_length=100),
    district: str | None = Query(default=None, max_length=120),
    market: str | None = Query(default=None, max_length=150),
    from_date: date | None = None,
    to_date: date | None = None,
):
    if from_date and to_date and from_date > to_date:
        raise HTTPException(status_code=422, detail="Start date must be on or before end date.")
    try:
        return historical_data.historical_prices(
            crop=crop, district=district, market=market,
            from_date=from_date, to_date=to_date,
        )
    except (OSError, ValueError) as error:
        raise HTTPException(status_code=503, detail=f"Historical data is unavailable: {error}") from error


@app.post("/api/historical/upload")
async def upload_historical_prices(
    file: UploadFile = File(...),
    price_unit: str = Form(...),
    farmer=Depends(farmer_user),
):
    content = await file.read(historical_data.MAX_UPLOAD_BYTES + 1)
    try:
        return historical_data.import_historical_csv(
            content=content,
            filename=file.filename or "historical.csv",
            price_unit=price_unit,
            uploaded_by=farmer["id"],
        )
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


# --------------------------------------------------
# ML DROPDOWN OPTIONS
# --------------------------------------------------

@app.get("/api/ml/options")
def ml_options(
    crop: str | None = None,
    district: str | None = None,
    market: str | None = None,
    variety: str | None = None,
    grade: str | None = None,
    _farmer=Depends(farmer_user),
):
    return get_ml_options(
        crop=crop,
        district=district,
        market=market,
        variety=variety,
        grade=grade,
    )


# --------------------------------------------------
# RELOAD HISTORICAL DATA CACHE
# --------------------------------------------------

@app.post("/api/ml/reload-history")
def reload_history(_farmer=Depends(farmer_user)):
    try:
        load_history.cache_clear()
        _eligible_live_combinations.cache_clear()
        df = load_history()

        match = df[
            (df["commodity"].str.strip().str.casefold() == "tomato")
            & (df["district"].str.strip().str.casefold() == "kolar")
            & (
                df["market"].str.strip().str.casefold()
                == "bangarpet apmc"
            )
            & (df["variety"].str.strip().str.casefold() == "tomato")
            & (df["grade"].str.strip().str.casefold() == "local")
        ]

        if match.empty:
            return {
                "success": False,
                "message": (
                    "Historical data loaded, but the test "
                    "combination was not found."
                ),
                "history_rows": len(df),
                "matching_rows": 0,
            }

        latest_date = match["arrival_date"].max()

        return {
            "success": True,
            "message": "Historical inference data reloaded successfully.",
            "history_rows": len(df),
            "matching_rows": len(match),
            "latest_matching_date": latest_date.date().isoformat(),
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to reload historical data: {str(error)}",
        )


# --------------------------------------------------
# LIVE ML PRICE FAIRNESS CHECK
# --------------------------------------------------

@app.post("/api/prices/fairness-check")
def fairness_check(payload: FairnessRequest, _farmer=Depends(farmer_user)):
    if not has_live_fairness_selection(
        payload.crop, payload.district, payload.market, payload.variety, payload.grade
    ):
        raise HTTPException(
            status_code=422,
            detail=(
                "No sufficiently recent mandi data is available for this exact crop, "
                "district, market, variety and grade."
            ),
        )
    result = check_ml_fairness(
        crop=payload.crop,
        location=payload.location,
        district=payload.district,
        market=payload.market,
        variety=payload.variety,
        grade=payload.grade,
        listed_price_per_kg=payload.listed_price,
    )
    if result.get("status") == "UNAVAILABLE":
        raise HTTPException(
            status_code=422,
            detail=result.get("message", "A valid price reference is unavailable."),
        )
    return result
