
from pathlib import Path
import pandas as pd

INPUT_FILE = Path("data/processed/karnataka_mandi_history_2022_2026.csv")
OUTPUT_FILE = Path("data/processed/karnataka_vegetable_training.csv")

CROPS = [
    "tomato",
    "onion",
    "potato",
    "brinjal",
    "green chilli",
]

print("Loading Karnataka historical data...")
df = pd.read_csv(INPUT_FILE)

# Normalize text fields
text_columns = [
    "state", "district", "market",
    "commodity", "variety", "grade"
]

for col in text_columns:
    if col in df.columns:
        df[col] = df[col].fillna("Unknown").astype(str).str.strip()

# Parse dates and prices
df["arrival_date"] = pd.to_datetime(
    df["arrival_date"], errors="coerce"
)

for col in ["min_price", "max_price", "modal_price"]:
    df[col] = pd.to_numeric(df[col], errors="coerce")

# Keep selected crops
df["commodity_normalized"] = (
    df["commodity"].str.casefold().str.strip()
)

df = df[
    df["commodity_normalized"].isin(CROPS)
].copy()

# Keep rows with valid dates and positive modal prices
df = df[
    df["arrival_date"].notna()
    & df["modal_price"].notna()
    & (df["modal_price"] > 0)
].copy()

# Remove exact duplicate records
df = df.drop_duplicates()

# Keep the original price fields and metadata.
# Do not fill missing minimum/maximum prices with invented values.
df = df.sort_values(
    ["arrival_date", "commodity", "district", "market"]
)

df.to_csv(OUTPUT_FILE, index=False)

print("\n========== TRAINING DATA SUMMARY ==========")
print("Rows:", len(df))
print("Crops:", df["commodity"].nunique())
print("\nRecords by crop:")
print(df["commodity"].value_counts())

print("\nRecords by year:")
print(df["arrival_date"].dt.year.value_counts().sort_index())

print("\nDate range:")
print(df["arrival_date"].min(), "to", df["arrival_date"].max())

print("\nMissing values:")
print(df[[
    "min_price", "max_price", "modal_price",
    "district", "market", "variety", "grade"
]].isna().sum())

print("\nSaved:", OUTPUT_FILE)
print("==========================================")
