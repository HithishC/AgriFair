
import pandas as pd
from pathlib import Path

file_path = Path(__file__).parent / "data" / "raw" / "mandi_prices_latest.csv"

if not file_path.exists():
    raise FileNotFoundError(f"Dataset not found: {file_path}")

df = pd.read_csv(file_path)

print("\n========== AGRIFAIR DATASET INSPECTION ==========")

print("\n1. DATASET SIZE")
print("Rows:", len(df))
print("Columns:", len(df.columns))
print("Column names:", list(df.columns))

print("\n2. MISSING VALUES")
print(df.isnull().sum().to_string())

print("\n3. DUPLICATE RECORDS")
print("Exact duplicate rows:", df.duplicated().sum())

print("\n4. DATE COVERAGE")
dates = pd.to_datetime(df["arrival_date"], errors="coerce", dayfirst=True)
print("Earliest date:", dates.min())
print("Latest date:", dates.max())
print("Unique dates:", dates.nunique())

print("\n5. COMMODITY COVERAGE")
print("Unique commodities:", df["commodity"].nunique())
print(df["commodity"].value_counts().head(15).to_string())

print("\n6. STATE COVERAGE")
print("Unique states:", df["state"].nunique())
print(df["state"].value_counts().to_string())

print("\n7. PRICE VALIDATION")
for column in ["min_price", "max_price", "modal_price"]:
    prices = pd.to_numeric(df[column], errors="coerce")
    print(
        f"{column}: valid={prices.notna().sum()}, "
        f"minimum={prices.min()}, maximum={prices.max()}"
    )

print("\n8. SAMPLE RECORDS")
print(df.head(5).to_string(index=False))

print("\n========== INSPECTION COMPLETE ==========")
