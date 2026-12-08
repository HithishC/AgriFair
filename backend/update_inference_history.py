
import pandas as pd
from pathlib import Path

BASE = Path(__file__).resolve().parent

HISTORY_FILE = BASE / "data/processed/karnataka_vegetable_training.csv"
RECENT_FILE = BASE / "data/raw/mandi_prices_latest.csv"
OUTPUT_FILE = BASE / "data/processed/karnataka_vegetable_inference_history.csv"

KEYS = ["commodity", "district", "market", "variety", "grade"]

SUPPORTED = ["tomato", "brinjal", "green chilli", "onion", "potato"]

# Load original history without modifying its dates.
history = pd.read_csv(HISTORY_FILE, dtype={"arrival_date": "string"})
recent = pd.read_csv(RECENT_FILE, dtype={"arrival_date": "string"})

# Validate original ISO dates.
original_dates = pd.to_datetime(
    history["arrival_date"],
    format="%Y-%m-%d",
    errors="coerce"
)

if original_dates.isna().any():
    raise ValueError("Original history contains invalid ISO dates.")

history["arrival_date"] = original_dates.dt.strftime("%Y-%m-%d")

# Keep supported Karnataka records.
recent = recent[
    recent["state"].astype(str).str.strip().str.casefold()
    .isin(["karnataka", "karnatak"])
].copy()

recent = recent[
    recent["commodity"].astype(str).str.strip().str.casefold()
    .isin(SUPPORTED)
].copy()

# Parse API dates separately.
recent_dates = pd.to_datetime(
    recent["arrival_date"],
    format="mixed",
    dayfirst=True,
    errors="coerce"
)

if recent_dates.isna().any():
    raise ValueError(
        "Recent API data contains invalid dates: "
        + str(recent.loc[recent_dates.isna(), "arrival_date"].unique()[:10])
    )

recent["arrival_date"] = recent_dates.dt.strftime("%Y-%m-%d")

# Match exact historical combinations.
def normalize_keys(df):
    result = df.copy()

    for col in KEYS:
        result[col] = (
            result[col].fillna("").astype(str).str.strip().str.casefold()
        )

    return result

history_norm = normalize_keys(history)
recent_norm = normalize_keys(recent)

canonical = {}

for _, row in history_norm.iterrows():
    key = tuple(row[col] for col in KEYS)
    canonical[key] = {
        col: history.loc[row.name, col]
        for col in KEYS
    }

matched_rows = []

for index, row in recent.iterrows():
    key = tuple(recent_norm.loc[index, col] for col in KEYS)

    if key in canonical:
        new_row = row.copy()

        for col in KEYS:
            new_row[col] = canonical[key][col]

        matched_rows.append(new_row)

matched = pd.DataFrame(matched_rows)

print("Exact matching recent records:", len(matched))

if matched.empty:
    raise RuntimeError("No matching recent records. Nothing saved.")

# Keep precisely the original training columns.
matched = matched.reindex(columns=history.columns)

# Preserve all original observations and append recent records.
combined = pd.concat([history, matched], ignore_index=True)

dedup_keys = KEYS + ["arrival_date"]

# Original history should already be unique.
if history.duplicated(subset=dedup_keys).any():
    raise ValueError("Original history contains duplicate observation keys.")

combined = combined.drop_duplicates(
    subset=dedup_keys,
    keep="last"
)

# Safety checks: never save a file that lost original observations.
if len(combined) < len(history):
    raise RuntimeError("Safety check failed: historical rows were lost.")

if len(combined) != len(history) + len(matched):
    raise RuntimeError(
        "Unexpected duplicate observations detected. "
        "Inspect before using this file."
    )

combined = combined.sort_values(KEYS + ["arrival_date"])

OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
combined.to_csv(OUTPUT_FILE, index=False)

print("\n========== UPDATE COMPLETE ==========")
print("Original rows:", len(history))
print("Recent matched rows:", len(matched))
print("Final inference rows:", len(combined))
print("Earliest date:", combined["arrival_date"].min())
print("Latest date:", combined["arrival_date"].max())
print("Missing dates:", combined["arrival_date"].isna().sum())
print("Saved:", OUTPUT_FILE)
