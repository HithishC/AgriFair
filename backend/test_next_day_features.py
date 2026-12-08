
from datetime import date

from app.services.ml_price_model import (
    load_history,
    build_prediction_features,
)

# Reload the latest inference history
load_history.cache_clear()
history = load_history()

features, info = build_prediction_features(
    history=history,
    crop="Tomato",
    district="Kolar",
    market="Bangarpet APMC",
    variety="Tomato",
    grade="Local",
    prediction_date=date(2026, 12, 3),
)

if features is None:
    print("No matching historical features found.")
else:
    print("NEXT-DAY FEATURE TEST")
    print("---------------------")
    print("Latest observation:", info["latest_observation_date"])
    print("History age:", info["history_age_days"], "days")
    print("Previous modal price:", info["latest_observed_modal_price"])
    print("Lag 1:", features.iloc[0]["lag_1"])
    print("Feature row:")
    print(features.to_string(index=False))
