
from pathlib import Path
import json
import joblib
import numpy as np
import pandas as pd

from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
from sklearn.ensemble import RandomForestRegressor
from sklearn.pipeline import Pipeline
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

# ---------------- CONFIGURATION ----------------

DATA_FILE = Path("data/processed/karnataka_vegetable_training.csv")
MODEL_DIR = Path("models")
MODEL_DIR.mkdir(parents=True, exist_ok=True)

MODEL_FILE = MODEL_DIR / "karnataka_vegetable_price_model.joblib"
METRICS_FILE = MODEL_DIR / "training_metrics.json"

CATEGORICAL_FEATURES = [
    "commodity",
    "district",
    "market",
    "variety",
    "grade",
]

DATE_FEATURES = [
    "year",
    "month",
    "day_of_year",
]

FEATURES = CATEGORICAL_FEATURES + DATE_FEATURES
TARGET = "modal_price"

# ---------------- LOAD DATA ----------------

print("Loading training dataset...")
df = pd.read_csv(DATA_FILE)

df["arrival_date"] = pd.to_datetime(
    df["arrival_date"], errors="coerce"
)

df[TARGET] = pd.to_numeric(
    df[TARGET], errors="coerce"
)

df = df.dropna(subset=["arrival_date", TARGET]).copy()
df = df[df[TARGET] > 0].copy()

for col in CATEGORICAL_FEATURES:
    df[col] = (
        df[col]
        .fillna("Unknown")
        .astype(str)
        .str.strip()
    )
    df[col] = df[col].replace("", "Unknown")

df["year"] = df["arrival_date"].dt.year
df["month"] = df["arrival_date"].dt.month
df["day_of_year"] = df["arrival_date"].dt.dayofyear

# ---------------- CHRONOLOGICAL SPLIT ----------------

train = df[df["year"] <= 2024].copy()
validation = df[df["year"] == 2025].copy()
test = df[df["year"] == 2026].copy()

if train.empty or validation.empty or test.empty:
    raise ValueError(
        "Training, validation or test period is empty. "
        "Check the dataset date coverage."
    )

print("\n========== DATA SPLIT ==========")
print("Training records (2022-2024):", len(train))
print("Validation records (2025):", len(validation))
print("Test records (2026):", len(test))

# ---------------- MODEL PIPELINE ----------------

def create_model():
    preprocessing = ColumnTransformer(
        transformers=[
            (
                "categorical",
                OneHotEncoder(handle_unknown="ignore"),
                CATEGORICAL_FEATURES,
            ),
            (
                "numeric",
                "passthrough",
                DATE_FEATURES,
            ),
        ]
    )

    regressor = RandomForestRegressor(
        n_estimators=200,
        max_features=0.8,
        min_samples_leaf=3,
        random_state=42,
        n_jobs=-1,
    )

    return Pipeline([
        ("preprocessing", preprocessing),
        ("regressor", regressor),
    ])


# ---------------- METRICS ----------------

def evaluate(model, data, label):
    actual = data[TARGET].to_numpy()
    predicted = model.predict(data[FEATURES])

    mae = mean_absolute_error(actual, predicted)
    rmse = np.sqrt(mean_squared_error(actual, predicted))
    r2 = r2_score(actual, predicted)

    # Symmetric MAPE avoids division by zero.
    denominator = np.abs(actual) + np.abs(predicted)
    valid = denominator > 0

    smape = (
        np.mean(
            2 * np.abs(actual[valid] - predicted[valid])
            / denominator[valid]
        ) * 100
        if valid.any()
        else 0
    )

    print(f"\n{label}")
    print("-" * 35)
    print(f"MAE:   {mae:.2f}")
    print(f"RMSE:  {rmse:.2f}")
    print(f"R²:    {r2:.4f}")
    print(f"SMAPE: {smape:.2f}%")

    results = {
        "MAE": float(mae),
        "RMSE": float(rmse),
        "R2": float(r2),
        "SMAPE_percent": float(smape),
    }

    # Performance for each crop
    report = pd.DataFrame({
        "commodity": data["commodity"].values,
        "actual": actual,
        "predicted": predicted,
    })

    print("\nPerformance by crop:")
    for crop, group in report.groupby("commodity"):
        crop_mae = mean_absolute_error(
            group["actual"], group["predicted"]
        )
        print(f"{crop}: MAE = {crop_mae:.2f}")

    return results


# ---------------- BASELINE ----------------

# Predict the training-period median for each crop.
# This provides a simple benchmark for the ML model.
crop_medians = train.groupby("commodity")[TARGET].median()
global_median = float(train[TARGET].median())

def baseline_predictions(data):
    return data["commodity"].map(crop_medians).fillna(
        global_median
    ).to_numpy()


def evaluate_baseline(data, label):
    actual = data[TARGET].to_numpy()
    predicted = baseline_predictions(data)

    mae = mean_absolute_error(actual, predicted)
    rmse = np.sqrt(mean_squared_error(actual, predicted))

    print(f"\n{label} baseline (crop median)")
    print(f"MAE:  {mae:.2f}")
    print(f"RMSE: {rmse:.2f}")

    return {
        "MAE": float(mae),
        "RMSE": float(rmse),
    }


# ---------------- VALIDATION ----------------

print("\nTraining initial Random Forest model...")

model = create_model()

model.fit(
    train[FEATURES],
    train[TARGET],
)

validation_results = evaluate(
    model,
    validation,
    "2025 VALIDATION RESULTS",
)

validation_baseline = evaluate_baseline(
    validation,
    "2025",
)

# ---------------- FINAL TEST ----------------

# After validation, train using all data through 2025.
# Keep 2026 untouched for final evaluation.
development = df[df["year"] <= 2025].copy()

print("\nRetraining final model using 2022-2025...")

final_model = create_model()

final_model.fit(
    development[FEATURES],
    development[TARGET],
)

test_results = evaluate(
    final_model,
    test,
    "2026 FINAL TEST RESULTS",
)

test_baseline = evaluate_baseline(
    test,
    "2026",
)

# ---------------- SAVE MODEL ----------------

joblib.dump(final_model, MODEL_FILE)

summary = {
    "model": "RandomForestRegressor",
    "target": TARGET,
    "features": FEATURES,
    "training_period": "2022-2024",
    "validation_period": "2025",
    "final_model_training_period": "2022-2025",
    "test_period": "2026 through available data",
    "training_records": int(len(train)),
    "validation_records": int(len(validation)),
    "final_training_records": int(len(development)),
    "test_records": int(len(test)),
    "validation_metrics": validation_results,
    "validation_baseline": validation_baseline,
    "test_metrics": test_results,
    "test_baseline": test_baseline,
    "price_unit": "Original source unit; not converted",
}

with open(METRICS_FILE, "w", encoding="utf-8") as file:
    json.dump(summary, file, indent=4)

print("\n========== MODEL SAVED ==========")
print("Model:", MODEL_FILE)
print("Metrics:", METRICS_FILE)
print("=================================")
