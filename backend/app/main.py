
from datetime import date
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.services.market_data import get_products
from app.services.ml_price_model import (
    check_ml_fairness,
    get_ml_options,
    load_history,
    predict_historical_price,
)


app = FastAPI(
    title="AgriFair API",
    version="0.4.0",
    description=(
        "AgriFair API with Random Forest V2 historical mandi "
        "price analysis and experimental historical prediction."
    ),
)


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


class HistoricalPredictionRequest(BaseModel):
    crop: str = Field(min_length=1, max_length=80)
    district: str = Field(min_length=1, max_length=100)
    market: str = Field(min_length=1, max_length=150)
    variety: str = Field(min_length=1, max_length=100)
    grade: str = Field(min_length=1, max_length=100)
    prediction_date: date


# --------------------------------------------------
# ROOT / HEALTH CHECK
# --------------------------------------------------

@app.get("/")
def root():
    return {
        "app": "AgriFair",
        "status": "running",
        "price_model": "Random Forest V2",
        "supported_crops": [
            "Tomato",
            "Brinjal",
            "Green Chilli",
            "Onion",
            "Potato",
        ],
        "data_mode": "Historical Karnataka ML dataset",
        "historical_prediction": True,
    }


# --------------------------------------------------
# MARKETPLACE PRODUCTS
# --------------------------------------------------

@app.get("/api/products")
def products():
    return get_products()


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
def reload_history():
    try:
        load_history.cache_clear()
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
def fairness_check(payload: FairnessRequest):
    return check_ml_fairness(
        crop=payload.crop,
        location=payload.location,
        district=payload.district,
        market=payload.market,
        variety=payload.variety,
        grade=payload.grade,
        listed_price_per_kg=payload.listed_price,
    )


# --------------------------------------------------
# EXPERIMENTAL HISTORICAL PREDICTION
# --------------------------------------------------

@app.post("/api/ml/historical-prediction")
def historical_prediction(payload: HistoricalPredictionRequest):
    return predict_historical_price(
        crop=payload.crop,
        district=payload.district,
        market=payload.market,
        variety=payload.variety,
        grade=payload.grade,
        prediction_date=payload.prediction_date,
    )
