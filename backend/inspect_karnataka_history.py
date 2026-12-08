
from pathlib import Path
import pandas as pd

FILE = Path("data/processed/karnataka_mandi_history_2022_2026.csv")

df = pd.read_csv(FILE, low_memory=False)

df.columns = [c.strip().lower() for c in df.columns]

print("\n========== DATASET OVERVIEW ==========")
print("Rows:", len(df))
print("Columns:", list(df.columns))

required = [
    "state", "district", "market", "commodity",
    "arrival_date", "min_price", "max_price", "modal_price"
]

missing_columns = [c for c in required if c not in df.columns]

if missing_columns:
    print("\nMISSING REQUIRED COLUMNS:", missing_columns)
    print("Please share the column names printed above.")
    raise SystemExit(1)

# Convert fields
df["arrival_date"] = pd.to_datetime(
    df["arrival_date"], errors="coerce"
)

for col in ["min_price", "max_price", "modal_price"]:
    df[col] = pd.to_numeric(df[col], errors="coerce")

print("\n========== DATE COVERAGE ==========")
print("Earliest:", df["arrival_date"].min())
print("Latest:", df["arrival_date"].max())
print("Invalid dates:", df["arrival_date"].isna().sum())

print("\nRecords by year:")
print(df.groupby(df["arrival_date"].dt.year).size())

print("\nRecords by month:")
monthly = (
    df.groupby(df["arrival_date"].dt.to_period("M"))
    .size()
)
print(monthly.to_string())

print("\n========== GEOGRAPHIC COVERAGE ==========")
print("States:", df["state"].nunique())
print("Districts:", df["district"].nunique())
print("Markets:", df["market"].nunique())
print("Commodities:", df["commodity"].nunique())

print("\nTop 15 commodities:")
print(df["commodity"].value_counts().head(15))

print("\nTop 15 districts:")
print(df["district"].value_counts().head(15))

print("\n========== DATA QUALITY ==========")
print("\nMissing values:")
print(df[required].isna().sum())

print("\nExact duplicate rows:", df.duplicated().sum())

invalid_order = (
    (df["min_price"] > df["max_price"]) |
    (df["modal_price"] < df["min_price"]) |
    (df["modal_price"] > df["max_price"])
)

print("Invalid price order:", invalid_order.sum())

zero_or_negative = (
    (df[["min_price", "max_price", "modal_price"]] <= 0)
    .any(axis=1)
)

print("Records with zero/negative prices:", zero_or_negative.sum())

print("\nPrice summary:")
print(
    df[["min_price", "max_price", "modal_price"]]
    .describe(percentiles=[0.01, 0.25, 0.50, 0.75, 0.99])
)

print("\n========== POSSIBLE OUTLIERS ==========")
print(
    df.nlargest(15, "modal_price")[
        ["arrival_date", "district", "market",
         "commodity", "variety", "modal_price"]
    ].to_string(index=False)
)

print("\n========== FINISHED ==========")
