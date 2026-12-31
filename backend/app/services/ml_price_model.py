
from pathlib import Path
from functools import lru_cache
from datetime import datetime, date, timedelta
from zoneinfo import ZoneInfo
import json
from threading import Lock

import joblib
import numpy as np
import pandas as pd

# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parents[2]

MODEL_PATH = BASE_DIR / "models" / "karnataka_price_model_v2.joblib"
HISTORY_PATH = BASE_DIR / "data" / "processed" / "karnataka_vegetable_inference_history.csv"
METRICS_PATH = BASE_DIR / "models" / "training_metrics_v2.json"

MAX_HISTORY_AGE_DAYS = 30
# The saved V2 model was fit on observations through the end of 2025.
# Replays before this date would use a model trained on future data.
MODEL_TRAINING_CUTOFF = date(2025, 12, 31)

MODEL_PRICE_UNIT = "INR_PER_QUINTAL"
PRICE_DIVISOR = 100.0

FEATURES = [
    "commodity", "district", "market", "variety", "grade",
    "year", "month", "day_of_year", "lag_1",
    "rolling_mean_7", "rolling_mean_30",
    "rolling_std_7", "days_since_previous",
]

CATEGORICAL = [
    "commodity", "district", "market", "variety", "grade",
]

GROUP_KEYS = [
    "commodity", "district", "market", "variety", "grade",
]

# --------------------------------------------------
# DATE PARSING
# --------------------------------------------------

def parse_arrival_dates(series):
    """
    Supports ISO dates (YYYY-MM-DD) and day-first dates
    (DD/MM/YYYY or DD-MM-YYYY).
    """
    raw = series.astype("string").str.strip()
    parsed = pd.Series(pd.NaT, index=series.index, dtype="datetime64[ns]")

    iso_mask = raw.str.match(
        r"^\d{4}-\d{1,2}-\d{1,2}",
        na=False,
    )

    day_first_mask = raw.str.match(
        r"^\d{1,2}[/-]\d{1,2}[/-]\d{4}$",
        na=False,
    )

    parsed.loc[iso_mask] = pd.to_datetime(
        raw.loc[iso_mask],
        errors="coerce",
        format="%Y-%m-%d",
    )

    parsed.loc[day_first_mask] = pd.to_datetime(
        raw.loc[day_first_mask],
        errors="coerce",
        dayfirst=True,
    )

    remaining = ~(iso_mask | day_first_mask)

    parsed.loc[remaining] = pd.to_datetime(
        raw.loc[remaining],
        errors="coerce",
    )

    return parsed

# --------------------------------------------------
# LOAD MODEL AND HISTORICAL DATA
# --------------------------------------------------

_MODEL_LOAD_LOCK = Lock()
_MODEL_INSTANCE = None


def load_model():
    """Load the saved estimator once, on first demand, across request threads."""
    global _MODEL_INSTANCE
    if _MODEL_INSTANCE is not None:
        return _MODEL_INSTANCE

    with _MODEL_LOAD_LOCK:
        if _MODEL_INSTANCE is not None:
            return _MODEL_INSTANCE
        if not MODEL_PATH.exists():
            raise FileNotFoundError(
                f"Trained model not found: {MODEL_PATH}"
            )
        _MODEL_INSTANCE = joblib.load(MODEL_PATH)
        return _MODEL_INSTANCE


@lru_cache(maxsize=1)
def get_supported_crops():
    """Return model-supported crops without unpickling the large model when possible."""
    # The V2 metrics sidecar is tiny and records per-crop test metrics. Reading
    # it avoids loading the 389 MB estimator for health checks and dropdowns.
    crops = load_metrics().get("test_crop_mae", {})
    if isinstance(crops, dict) and crops:
        return sorted(
            {str(crop) for crop in crops if str(crop).strip()},
            key=str.casefold,
        )

    # Keep compatibility with older or custom model bundles without metadata.
    model = load_model()
    encoder = model.named_steps["preprocessor"].named_transformers_["categorical"]
    return sorted(
        {str(crop) for crop in encoder.categories_[0] if str(crop).strip()},
        key=str.casefold,
    )

@lru_cache(maxsize=1)
def load_history():
    if not HISTORY_PATH.exists():
        raise FileNotFoundError(
            f"Historical dataset not found: {HISTORY_PATH}"
        )

    df = pd.read_csv(HISTORY_PATH, low_memory=False)

    required = GROUP_KEYS + ["arrival_date", "modal_price"]
    missing = [col for col in required if col not in df.columns]

    if missing:
        raise ValueError(
            f"Historical dataset is missing columns: {missing}"
        )

    df["arrival_date"] = parse_arrival_dates(df["arrival_date"])

    df["modal_price"] = pd.to_numeric(
        df["modal_price"],
        errors="coerce",
    )

    df = df.dropna(
        subset=["arrival_date", "modal_price"]
    ).copy()

    df = df[df["modal_price"] > 0].copy()

    for col in CATEGORICAL:
        df[col] = (
            df[col]
            .fillna("Unknown")
            .astype(str)
            .str.strip()
            .replace("", "Unknown")
        )

    df = df.sort_values(
        GROUP_KEYS + ["arrival_date"]
    ).reset_index(drop=True)

    if df.empty:
        raise ValueError(
            "Historical dataset contains no usable records."
        )

    return df

@lru_cache(maxsize=1)
def load_metrics():
    if not METRICS_PATH.exists():
        return {}

    try:
        with open(METRICS_PATH, "r", encoding="utf-8") as file:
            return json.load(file)
    except (OSError, json.JSONDecodeError):
        return {}

# --------------------------------------------------
# HELPER FUNCTIONS
# --------------------------------------------------

def today_in_india():
    return datetime.now(
        ZoneInfo("Asia/Kolkata")
    ).date()

def find_exact_value(df, column, requested_value):
    if requested_value is None:
        return None

    requested = str(requested_value).strip().casefold()

    if not requested:
        return None

    for value in df[column].dropna().unique():
        if str(value).strip().casefold() == requested:
            return str(value)

    return None

def unavailable(reason_code, message, **extra):
    return {
        "prediction_available": False,
        "status": "UNAVAILABLE",
        "reason_code": reason_code,
        "message": message,
        "data_mode": "HISTORICAL ML DATA",
        **extra,
    }

def resolve_market_selection(
    history,
    crop,
    district,
    market,
    variety,
    grade,
):
    requested = {
        "commodity": crop,
        "district": district,
        "market": market,
        "variety": variety,
        "grade": grade,
    }

    resolved = {}

    for column, value in requested.items():
        canonical = find_exact_value(
            history,
            column,
            value,
        )

        if canonical is None:
            return None, unavailable(
                "no_matching_history",
                f"No matching historical value was found for "
                f"{column}: {value}. Choose an available dataset option.",
                field=column,
                requested_value=value,
            )

        resolved[column] = canonical

    return resolved, None

# --------------------------------------------------
# OPTIONS FOR THE FRONTEND
# --------------------------------------------------

def get_historical_ml_options(
    crop=None,
    district=None,
    market=None,
    variety=None,
    grade=None,
):
    """
    Return cascading dropdown options from the full historical inference data.

    Each level is filtered by all selections made before it:
    crop -> district -> market -> variety -> grade.

    The function deliberately uses the inference dataset, not the
    training dataset, so dropdown values reflect combinations that
    actually exist in the live prediction history.
    """
    df = load_history()

    result = {
        "supported_crops": get_supported_crops(),
        "districts": [],
        "markets": [],
        "varieties": [],
        "grades": [],
    }

    if crop is None or not str(crop).strip():
        return result

    canonical_crop = find_exact_value(df, "commodity", crop)

    if canonical_crop not in get_supported_crops():
        return result

    filtered = df[df["commodity"] == canonical_crop].copy()

    result["districts"] = sorted(
        filtered["district"].dropna().astype(str).unique().tolist(),
        key=str.casefold,
    )

    if district is None or not str(district).strip():
        return result

    canonical_district = find_exact_value(
        filtered, "district", district
    )
    if canonical_district is None:
        return result

    filtered = filtered[filtered["district"] == canonical_district]

    result["markets"] = sorted(
        filtered["market"].dropna().astype(str).unique().tolist(),
        key=str.casefold,
    )

    if market is None or not str(market).strip():
        return result

    canonical_market = find_exact_value(
        filtered, "market", market
    )
    if canonical_market is None:
        return result

    filtered = filtered[filtered["market"] == canonical_market]

    result["varieties"] = sorted(
        filtered["variety"].dropna().astype(str).unique().tolist(),
        key=str.casefold,
    )

    if variety is None or not str(variety).strip():
        return result

    canonical_variety = find_exact_value(
        filtered, "variety", variety
    )
    if canonical_variety is None:
        return result

    filtered = filtered[filtered["variety"] == canonical_variety]

    result["grades"] = sorted(
        filtered["grade"].dropna().astype(str).unique().tolist(),
        key=str.casefold,
    )

    # The grade parameter is accepted for a consistent API contract.
    # No further dropdown level currently depends on it.
    return result


@lru_cache(maxsize=3)
def _eligible_live_combinations(as_of_date):
    """Return model-supported exact combinations with recent observations.

    Dropdown discovery must not load and score the large saved estimator. The
    selected combination is validated and predicted when the farmer submits a
    price check.
    """
    history = load_history()
    if history.empty:
        return ()

    required = GROUP_KEYS + ["arrival_date", "modal_price"]
    if any(column not in history.columns for column in required):
        return ()

    minimum_date = as_of_date - timedelta(days=MAX_HISTORY_AGE_DAYS)
    supported = {crop.casefold() for crop in get_supported_crops()}
    candidates = []

    for key, group in history.groupby(GROUP_KEYS, sort=False, dropna=True):
        combination = tuple(str(value).strip() for value in key)
        if combination[0].casefold() not in supported:
            continue

        dates = group["arrival_date"].dt.date
        modal_prices = pd.to_numeric(group["modal_price"], errors="coerce")
        valid_price = np.isfinite(modal_prices) & (modal_prices > 0)
        recent = group[
            (dates < as_of_date)
            & (dates >= minimum_date)
            & valid_price
        ]
        if recent.empty:
            continue
        candidates.append(combination)

    return tuple(candidates)


def _match_option(frame, column, requested):
    if requested is None or not str(requested).strip():
        return None
    selected = str(requested).strip().casefold()
    for value in frame[column].dropna().unique():
        if str(value).strip().casefold() == selected:
            return value
    return None


def get_ml_options(crop=None, district=None, market=None, variety=None, grade=None):
    """Return options for model-supported combinations with fresh observations."""
    as_of_date = today_in_india()
    combinations = _eligible_live_combinations(as_of_date)
    columns = GROUP_KEYS
    eligible = pd.DataFrame(combinations, columns=columns)
    result = {
        "supported_crops": [],
        "districts": [],
        "markets": [],
        "varieties": [],
        "grades": [],
        "reference_date": as_of_date.isoformat(),
        "maximum_history_age_days": MAX_HISTORY_AGE_DAYS,
    }

    if eligible.empty:
        result["message"] = "No recent mandi data is available for a live price check."
        return result

    result["supported_crops"] = sorted(
        eligible["commodity"].dropna().unique().tolist(), key=str.casefold
    )
    selections = [
        ("commodity", crop, "districts"),
        ("district", district, "markets"),
        ("market", market, "varieties"),
        ("variety", variety, "grades"),
    ]
    filtered = eligible
    for column, requested, output_key in selections:
        if requested is None or not str(requested).strip():
            break
        canonical = _match_option(filtered, column, requested)
        if canonical is None:
            break
        filtered = filtered[filtered[column] == canonical]
        result[output_key] = sorted(
            filtered[GROUP_KEYS[GROUP_KEYS.index(column) + 1]].dropna().unique().tolist(),
            key=str.casefold,
        )

    if grade is not None and str(grade).strip() and not filtered.empty:
        canonical_grade = _match_option(filtered, "grade", grade)
        if canonical_grade is None:
            result["message"] = "No recent mandi data is available for this exact selection."
    elif crop is not None and not result["districts"]:
        result["message"] = "No recent mandi data is available for this crop."

    return result


def has_live_fairness_selection(crop, district, market, variety, grade):
    options = get_ml_options(crop, district, market, variety)
    selected_grade = str(grade or "").strip().casefold()
    return any(value.casefold() == selected_grade for value in options["grades"])

# --------------------------------------------------
# HISTORICAL FEATURE GENERATION
# --------------------------------------------------

def build_prediction_features(
    history,
    crop,
    district,
    market,
    variety,
    grade,
    prediction_date,
):
    """
    Only observations strictly before prediction_date are used.
    The target date's actual price is never used as an input.
    """

    group = history.copy()

    requested = {
        "commodity": crop,
        "district": district,
        "market": market,
        "variety": variety,
        "grade": grade,
    }

    for column, value in requested.items():
        group = group[group[column] == value]

    group = group[
        group["arrival_date"].dt.date < prediction_date
    ]

    group = group.sort_values("arrival_date")

    if group.empty:
        return None, None

    latest_date = group.iloc[-1]["arrival_date"].date()

    previous_prices = (
        group["modal_price"]
        .astype(float)
        .to_numpy()
    )

    latest_price = float(previous_prices[-1])

    last_7 = previous_prices[-7:]
    last_30 = previous_prices[-30:]

    features = {
        "commodity": crop,
        "district": district,
        "market": market,
        "variety": variety,
        "grade": grade,
        "year": prediction_date.year,
        "month": prediction_date.month,
        "day_of_year": prediction_date.timetuple().tm_yday,
        "lag_1": latest_price,
        "rolling_mean_7": (
            float(np.mean(last_7)) if len(last_7) >= 2 else np.nan
        ),
        "rolling_mean_30": (
            float(np.mean(last_30)) if len(last_30) >= 3 else np.nan
        ),
        "rolling_std_7": (
            float(np.std(last_7, ddof=1))
            if len(last_7) >= 2 else np.nan
        ),
        "days_since_previous": (
            prediction_date - latest_date
        ).days,
    }

    return pd.DataFrame(
        [features],
        columns=FEATURES,
    ), {
        "latest_observation_date": latest_date.isoformat(),
        "latest_observed_modal_price": latest_price,
        "history_age_days": (
            prediction_date - latest_date
        ).days,
        "previous_observations": len(previous_prices),
    }

# --------------------------------------------------
# SHARED MODEL PREDICTION
# --------------------------------------------------

def generate_reference_prediction(
    crop,
    district,
    market,
    variety,
    grade,
    prediction_date,
):
    history = load_history()

    resolved, error = resolve_market_selection(
        history,
        crop,
        district,
        market,
        variety,
        grade,
    )

    if error:
        return None, error

    feature_row, history_info = build_prediction_features(
        history=history,
        crop=resolved["commodity"],
        district=resolved["district"],
        market=resolved["market"],
        variety=resolved["variety"],
        grade=resolved["grade"],
        prediction_date=prediction_date,
    )

    if feature_row is None:
        return None, unavailable(
            "no_matching_history",
            "There are no previous observations for this exact "
            "crop, district, market, variety and grade combination.",
        )

    history_age = history_info["history_age_days"]

    if history_age > MAX_HISTORY_AGE_DAYS:
        return None, unavailable(
            "stale_historical_data",
            "The latest matching market observation is too old "
            "for a reliable comparison.",
            latest_observation_date=history_info[
                "latest_observation_date"
            ],
            history_age_days=history_age,
            maximum_allowed_age_days=MAX_HISTORY_AGE_DAYS,
        )

    try:
        model = load_model()
    except (FileNotFoundError, OSError):
        return None, unavailable(
            "model_unavailable",
            "The price model is not available. Marketplace features remain available; restore the saved model to use price analysis.",
        )

    predicted_source_price = float(
        model.predict(feature_row)[0]
    )

    if (
        not np.isfinite(predicted_source_price)
        or predicted_source_price <= 0
    ):
        return None, unavailable(
            "invalid_model_prediction",
            "The model did not produce a valid positive price.",
        )

    predicted_price_per_kg = (
        predicted_source_price / PRICE_DIVISOR
    )

    result = {
        "prediction_available": True,
        "prediction_date": prediction_date.isoformat(),
        "crop": resolved["commodity"],
        "district": resolved["district"],
        "market": resolved["market"],
        "variety": resolved["variety"],
        "grade": resolved["grade"],
        "predicted_modal_price_per_quintal": round(
            predicted_source_price, 2
        ),
        "predicted_price_per_kg": round(
            predicted_price_per_kg, 2
        ),
        "latest_observed_price_per_kg": round(
            history_info["latest_observed_modal_price"]
            / PRICE_DIVISOR,
            2,
        ),
        "latest_observation_date": history_info[
            "latest_observation_date"
        ],
        "history_age_days": history_age,
        "previous_observations": history_info[
            "previous_observations"
        ],
        "maximum_allowed_history_age_days": MAX_HISTORY_AGE_DAYS,
        "source_price_unit_assumption": MODEL_PRICE_UNIT,
        "price_conversion": (
            "Source price divided by 100 to convert "
            "INR/quintal to INR/kg."
        ),
    }

    selection = history[
        (history["commodity"] == resolved["commodity"])
        & (history["district"] == resolved["district"])
        & (history["market"] == resolved["market"])
        & (history["variety"] == resolved["variety"])
        & (history["grade"] == resolved["grade"])
    ].copy()
    selection["observation_date"] = selection["arrival_date"].dt.date
    trend_start = prediction_date - timedelta(days=MAX_HISTORY_AGE_DAYS)
    daily_prices = (
        selection[
            (selection["observation_date"] >= trend_start)
            & (selection["observation_date"] < prediction_date)
        ]
        .groupby("observation_date")["modal_price"]
        .mean()
        .sort_index()
    )
    if len(daily_prices) >= 2:
        chart_data = []
        previous_price = None
        for observation_date, source_price in daily_prices.items():
            actual_price = float(source_price) / PRICE_DIVISOR
            chart_data.append({
                "date": observation_date.isoformat(),
                "actual_price_per_kg": round(actual_price, 2),
                "predicted_price_per_kg": None,
                "actual_change_per_kg": (
                    round(actual_price - previous_price, 2)
                    if previous_price is not None else None
                ),
                "predicted_change_per_kg": None,
            })
            previous_price = actual_price
        chart_data.append({
            "date": prediction_date.isoformat(),
            "actual_price_per_kg": None,
            "predicted_price_per_kg": round(predicted_price_per_kg, 2),
            "actual_change_per_kg": None,
            "predicted_change_per_kg": None,
        })
        result["chart_data"] = chart_data

    return result, None

# --------------------------------------------------
# LIVE ML FAIRNESS CHECK
# --------------------------------------------------

def check_ml_fairness(
    crop,
    location,
    district,
    market,
    variety,
    grade,
    listed_price_per_kg,
):
    request_context = {
        "crop": crop,
        "location": location,
        "district": district,
        "market": market,
        "variety": variety,
        "grade": grade,
        "listed_price_per_kg": round(float(listed_price_per_kg), 2),
    }

    supported_crops = get_supported_crops()
    if crop.strip().casefold() not in [item.casefold() for item in supported_crops]:
        return unavailable(
            "unsupported_crop",
            "The saved V2 model does not support this crop.",
            supported_crops=supported_crops,
            **request_context,
        )

    required = {
        "district": district,
        "market": market,
        "variety": variety,
        "grade": grade,
    }

    missing = [
        name for name, value in required.items()
        if value is None or not str(value).strip()
    ]

    if missing:
        return unavailable(
            "missing_market_details",
            "Select the district, market, variety and grade "
            "to obtain a market-specific prediction.",
            missing_fields=missing,
            **request_context,
        )

    prediction, error = generate_reference_prediction(
        crop=crop,
        district=district,
        market=market,
        variety=variety,
        grade=grade,
        prediction_date=today_in_india(),
    )

    if error:
        return {**error, **request_context}

    predicted_price = prediction["predicted_price_per_kg"]
    listed = float(listed_price_per_kg)

    lower = round(predicted_price * 0.90, 2)
    upper = round(predicted_price * 1.10, 2)

    if listed < lower:
        status = "UNDERPRICED"
        explanation = (
            "The listed price is more than 10% below the "
            "model-estimated mandi benchmark."
        )
        recommendation = (
            "Review the entered price against current local market conditions before listing."
        )
    elif listed > upper:
        status = "OVERPRICED"
        explanation = (
            "The listed price is more than 10% above the "
            "model-estimated mandi benchmark."
        )
        recommendation = (
            "Compare the entered price with nearby buyer offers and the recent mandi reference."
        )
    else:
        status = "FAIR"
        explanation = (
            "The listed price is within 10% of the "
            "model-estimated mandi benchmark."
        )
        recommendation = (
            "The entered price is within the current model band; confirm local demand before sale."
        )

    difference = round(
        ((listed - predicted_price) / predicted_price) * 100,
        2,
    )

    metrics = load_metrics()

    return {
        **prediction,
        "location": location,
        "listed_price_per_kg": round(listed, 2),
        "reference_price_per_kg": predicted_price,
        "lower_price_per_kg": lower,
        "upper_price_per_kg": upper,
        "difference_per_kg": round(listed - predicted_price, 2),
        "difference_percent": difference,
        "status": status,
        "explanation": explanation,
        "recommendation": recommendation,
        "data_mode": "LIVE FAIRNESS CHECK",
        "method": (
            "Random Forest V2 using historical lag and rolling "
            "market-price features."
        ),
        "test_metrics": metrics.get("test_model", {}),
        "test_baseline_metrics": metrics.get(
            "test_baselines", {}
        ),
        "disclaimer": (
            "This is an experimental market benchmark, not a "
            "guarantee of the price a farmer should receive. "
            "The model did not outperform the last-observed-price "
            "baseline on the 2026 test set. Wholesale mandi prices "
            "may differ from retail prices."
        ),
    }

# --------------------------------------------------
# HISTORICAL PREDICTION REPLAY
# --------------------------------------------------

def predict_historical_price(
    crop,
    district,
    market,
    variety,
    grade,
    prediction_date,
):
    """
    Experimental historical replay.

    Uses only observations strictly before prediction_date.
    Retains the 30-day history freshness rule.
    """

    if isinstance(prediction_date, datetime):
        prediction_date = prediction_date.date()

    if not isinstance(prediction_date, date):
        return unavailable(
            "invalid_prediction_date",
            "Provide a valid historical prediction date.",
        )

    if prediction_date >= today_in_india():
        return unavailable(
            "date_not_in_past",
            "Historical prediction mode only accepts dates before today.",
        )

    if prediction_date <= MODEL_TRAINING_CUTOFF:
        return unavailable(
            "date_before_model_training_cutoff",
            "This model was trained on data through 2025-12-31, so it cannot "
            "produce a valid historical replay for dates on or before that cutoff.",
            model_training_cutoff=MODEL_TRAINING_CUTOFF.isoformat(),
        )

    supported_crops = get_supported_crops()
    if crop.strip().casefold() not in [item.casefold() for item in supported_crops]:
        return unavailable(
            "unsupported_crop",
            "The saved V2 model does not support this crop.",
            supported_crops=supported_crops,
        )

    required = {
        "district": district,
        "market": market,
        "variety": variety,
        "grade": grade,
    }

    missing = [
        name for name, value in required.items()
        if value is None or not str(value).strip()
    ]

    if missing:
        return unavailable(
            "missing_market_details",
            "Select district, market, variety and grade.",
            missing_fields=missing,
        )

    prediction, error = generate_reference_prediction(
        crop=crop,
        district=district,
        market=market,
        variety=variety,
        grade=grade,
        prediction_date=prediction_date,
    )

    if error:
        return error

    # Walk-forward estimates are generated only after the model's training
    # cutoff. Each target date uses observations strictly before that date.
    history = load_history()
    selected_rows = history[
        (history["commodity"] == prediction["crop"])
        & (history["district"] == prediction["district"])
        & (history["market"] == prediction["market"])
        & (history["variety"] == prediction["variety"])
        & (history["grade"] == prediction["grade"])
    ].copy()
    selected_rows["observation_date"] = selected_rows["arrival_date"].dt.date
    chart_actual_by_date = (
        selected_rows[selected_rows["observation_date"] <= prediction_date]
        .groupby("observation_date")["modal_price"]
        .mean()
        .to_dict()
    )
    selected_rows = selected_rows[
        (selected_rows["observation_date"] > MODEL_TRAINING_CUTOFF)
        & (selected_rows["observation_date"] <= prediction_date)
    ]
    actual_by_date = (
        selected_rows.groupby("observation_date")["modal_price"]
        .mean()
        .to_dict()
    )

    target_dates = sorted(set(actual_by_date) | {prediction_date})
    prediction_dates = []
    feature_rows = []
    for target_date in target_dates:
        features, feature_info = build_prediction_features(
            history=history,
            crop=prediction["crop"],
            district=prediction["district"],
            market=prediction["market"],
            variety=prediction["variety"],
            grade=prediction["grade"],
            prediction_date=target_date,
        )
        if (
            features is not None
            and feature_info["history_age_days"] <= MAX_HISTORY_AGE_DAYS
        ):
            prediction_dates.append(target_date)
            feature_rows.append(features.iloc[0])

    predicted_by_date = {}
    if feature_rows:
        try:
            model = load_model()
            matrix = pd.DataFrame(feature_rows, columns=FEATURES)
            values = model.predict(matrix)
            predicted_by_date = {
                target_date: float(value) / PRICE_DIVISOR
                for target_date, value in zip(prediction_dates, values)
                if np.isfinite(value) and value > 0
            }
        except (FileNotFoundError, OSError):
            return unavailable(
                "model_unavailable",
                "The price model is not available. Marketplace features remain available; restore the saved model to use price analysis.",
            )

    chart_data = []
    previous_actual = None
    previous_prediction = None
    for target_date in sorted(set(chart_actual_by_date) | set(predicted_by_date)):
        actual_price = chart_actual_by_date.get(target_date)
        if actual_price is not None:
            actual_price = float(actual_price) / PRICE_DIVISOR
        predicted_price = predicted_by_date.get(target_date)
        chart_data.append({
            "date": target_date.isoformat(),
            "actual_price_per_kg": (
                round(actual_price, 2) if actual_price is not None else None
            ),
            "predicted_price_per_kg": (
                round(predicted_price, 2)
                if predicted_price is not None else None
            ),
            "actual_change_per_kg": (
                round(actual_price - previous_actual, 2)
                if actual_price is not None and previous_actual is not None
                else None
            ),
            "predicted_change_per_kg": (
                round(predicted_price - previous_prediction, 2)
                if predicted_price is not None and previous_prediction is not None
                else None
            ),
        })
        if actual_price is not None:
            previous_actual = actual_price
        if predicted_price is not None:
            previous_prediction = predicted_price

    actual_target = chart_actual_by_date.get(prediction_date)
    actual_target_per_kg = (
        float(actual_target) / PRICE_DIVISOR
        if actual_target is not None else None
    )
    prediction["chart_data"] = chart_data
    prediction["actual_price_for_prediction_date_per_kg"] = (
        round(actual_target_per_kg, 2)
        if actual_target_per_kg is not None else None
    )
    prediction["prediction_error_per_kg"] = (
        round(prediction["predicted_price_per_kg"] - actual_target_per_kg, 2)
        if actual_target_per_kg is not None else None
    )
    prediction["prediction_error_absolute_per_kg"] = (
        round(abs(prediction["predicted_price_per_kg"] - actual_target_per_kg), 2)
        if actual_target_per_kg is not None else None
    )
    prediction["model_training_cutoff"] = MODEL_TRAINING_CUTOFF.isoformat()

    metrics = load_metrics()

    return {
        **prediction,
        "status": "HISTORICAL_PREDICTION",
        "data_mode": "EXPERIMENTAL HISTORICAL REPLAY",
        "method": (
            "Random Forest V2 using observations strictly before "
            "the selected prediction date."
        ),
        "test_metrics": metrics.get("test_model", {}),
        "test_baseline_metrics": metrics.get(
            "test_baselines", {}
        ),
        "disclaimer": (
            "This is an experimental historical prediction replay, "
            "not an independently validated backtest. Confirm that "
            "the model training cutoff predates the selected date "
            "before interpreting it as historical performance. "
            "The prediction does not use the selected date's actual "
            "modal price."
        ),
    }
