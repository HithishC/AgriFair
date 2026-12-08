
from datetime import date

from app.services.ml_price_model import (
    load_history,
    load_model,
    build_prediction_features,
    PRICE_DIVISOR,
)

load_history.cache_clear()

history = load_history()
model = load_model()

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
    print("Prediction unavailable: no matching history.")
else:
    predicted_quintal = float(model.predict(features)[0])
    predicted_kg = predicted_quintal / PRICE_DIVISOR

    print("\nAGRIFAIR NEXT-DAY ML PREDICTION")
    print("--------------------------------")
    print("Crop: Tomato")
    print("Market: Bangarpet APMC")
    print("Prediction date: 03-12-2026")
    print("Latest observation:", info["latest_observation_date"])
    print("Latest observed price:", info["latest_observed_modal_price"])
    print("Predicted price per quintal:", round(predicted_quintal, 2))
    print("Predicted price per kg:", round(predicted_kg, 2))
