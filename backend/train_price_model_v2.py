
from pathlib import Path
import json
import joblib
import numpy as np
import pandas as pd

from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

DATA_FILE = Path("data/processed/karnataka_vegetable_training.csv")
MODEL_DIR = Path("models")
MODEL_DIR.mkdir(exist_ok=True)

GROUP_KEYS = [
    "commodity", "district", "market", "variety", "grade"
]

CATEGORICAL = [
    "commodity", "district", "market", "variety", "grade"
]

NUMERIC = [
    "year", "month", "day_of_year",
    "lag_1", "rolling_mean_7",
    "rolling_mean_30", "rolling_std_7",
    "days_since_previous"
]

FEATURES = CATEGORICAL + NUMERIC
TARGET = "modal_price"

# ---------------- LOAD DATA ----------------

print("Loading dataset...")
df = pd.read_csv(DATA_FILE)

df["arrival_date"] = pd.to_datetime(
    df["arrival_date"], errors="coerce"
)
df[TARGET] = pd.to_numeric(df[TARGET], errors="coerce")

df = df.dropna(subset=["arrival_date", TARGET])
df = df[df[TARGET] > 0].copy()

for col in CATEGORICAL:
    df[col] = (
        df[col].fillna("Unknown")
        .astype(str).str.strip()
        .replace("", "Unknown")
    )

df = df.sort_values(
    GROUP_KEYS + ["arrival_date"]
).reset_index(drop=True)

# ---------------- HISTORICAL FEATURES ----------------
# Every feature uses previous observations only.
# No current or future modal price is used as an input.

grouped = df.groupby(GROUP_KEYS, sort=False)

df["lag_1"] = grouped[TARGET].shift(1)

df["rolling_mean_7"] = grouped[TARGET].transform(
    lambda s: s.shift(1).rolling(7, min_periods=2).mean()
)

df["rolling_mean_30"] = grouped[TARGET].transform(
    lambda s: s.shift(1).rolling(30, min_periods=3).mean()
)

df["rolling_std_7"] = grouped[TARGET].transform(
    lambda s: s.shift(1).rolling(7, min_periods=2).std()
)

previous_date = grouped["arrival_date"].shift(1)

df["days_since_previous"] = (
    df["arrival_date"] - previous_date
).dt.days

df["year"] = df["arrival_date"].dt.year
df["month"] = df["arrival_date"].dt.month
df["day_of_year"] = df["arrival_date"].dt.dayofyear

# ---------------- SPLIT ----------------

train = df[df["year"] <= 2024].copy()
validation = df[df["year"] == 2025].copy()
test = df[df["year"] == 2026].copy()

if train.empty or validation.empty or test.empty:
    raise ValueError("One of the chronological data splits is empty.")

print("\nDataset split:")
print("Training:", len(train))
print("Validation:", len(validation))
print("Test:", len(test))

# ---------------- MODEL ----------------

preprocessor = ColumnTransformer([
    (
        "categorical",
        OneHotEncoder(
            handle_unknown="ignore",
            min_frequency=10
        ),
        CATEGORICAL
    ),
    (
        "numeric",
        Pipeline([
            ("imputer", SimpleImputer(strategy="median"))
        ]),
        NUMERIC
    )
])

def create_model():
    return Pipeline([
        ("preprocessor", preprocessor),
        ("regressor", RandomForestRegressor(
            n_estimators=300,
            max_features=0.8,
            min_samples_leaf=5,
            random_state=42,
            n_jobs=-1
        ))
    ])

# ---------------- BASELINES ----------------

crop_medians = train.groupby("commodity")[TARGET].median()
global_median = float(train[TARGET].median())

def evaluate_predictions(actual, predicted, label):
    mae = mean_absolute_error(actual, predicted)
    rmse = np.sqrt(mean_squared_error(actual, predicted))
    r2 = r2_score(actual, predicted)

    denominator = np.abs(actual) + np.abs(predicted)
    valid = denominator > 0
    smape = np.mean(
        2 * np.abs(actual[valid] - predicted[valid])
        / denominator[valid]
    ) * 100

    print(f"\n{label}")
    print(f"MAE:   {mae:.2f}")
    print(f"RMSE:  {rmse:.2f}")
    print(f"R²:    {r2:.4f}")
    print(f"SMAPE: {smape:.2f}%")

    return {
        "MAE": float(mae),
        "RMSE": float(rmse),
        "R2": float(r2),
        "SMAPE": float(smape)
    }

def evaluate_baselines(data, label):
    actual = data[TARGET].to_numpy()

    crop_prediction = (
        data["commodity"].map(crop_medians)
        .fillna(global_median).to_numpy()
    )

    last_prediction = (
        data["lag_1"].fillna(
            data["commodity"].map(crop_medians)
        ).fillna(global_median).to_numpy()
    )

    print(f"\n{label} BASELINES")
    crop_result = evaluate_predictions(
        actual, crop_prediction, "Crop median"
    )
    last_result = evaluate_predictions(
        actual, last_prediction, "Last observed market price"
    )

    return {
        "crop_median": crop_result,
        "last_observed_price": last_result
    }

# ---------------- VALIDATION ----------------

print("\nTraining improved Random Forest...")

model = create_model()
model.fit(train[FEATURES], train[TARGET])

validation_prediction = model.predict(validation[FEATURES])

validation_result = evaluate_predictions(
    validation[TARGET].to_numpy(),
    validation_prediction,
    "2025 VALIDATION - RANDOM FOREST V2"
)

validation_baselines = evaluate_baselines(
    validation, "2025"
)

# ---------------- FINAL TRAINING ----------------

development = df[df["year"] <= 2025].copy()

print("\nTraining final model on 2022-2025...")

final_model = create_model()
final_model.fit(development[FEATURES], development[TARGET])

test_prediction = final_model.predict(test[FEATURES])

test_result = evaluate_predictions(
    test[TARGET].to_numpy(),
    test_prediction,
    "2026 FINAL TEST - RANDOM FOREST V2"
)

test_baselines = evaluate_baselines(test, "2026")

# ---------------- CROP PERFORMANCE ----------------

print("\n2026 PERFORMANCE BY CROP:")

crop_report = {}

for crop in sorted(test["commodity"].unique()):
    mask = test["commodity"] == crop

    score = mean_absolute_error(
        test.loc[mask, TARGET],
        test_prediction[mask.to_numpy()]
    )

    crop_report[crop] = float(score)
    print(f"{crop}: MAE = {score:.2f}")

# ---------------- SAVE ----------------

model_path = MODEL_DIR / "karnataka_price_model_v2.joblib"
metrics_path = MODEL_DIR / "training_metrics_v2.json"

joblib.dump(final_model, model_path)

summary = {
    "model": "RandomForestRegressor with historical lag features",
    "features": FEATURES,
    "target": TARGET,
    "validation_period": "2025",
    "test_period": "2026 available observations",
    "validation_records": len(validation),
    "test_records": len(test),
    "validation_model": validation_result,
    "validation_baselines": validation_baselines,
    "test_model": test_result,
    "test_baselines": test_baselines,
    "test_crop_mae": crop_report,
    "note": "Rolling evaluation uses only earlier observed market prices. Original source price unit retained."
}

with open(metrics_path, "w", encoding="utf-8") as f:
    json.dump(summary, f, indent=4)

print("\n========== V2 MODEL SAVED ==========")
print(model_path)
print(metrics_path)
print("====================================")
