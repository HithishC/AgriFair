
import pandas as pd
from pathlib import Path

path = Path(__file__).parent / "data" / "raw" / "mandi_prices_latest.csv"
df = pd.read_csv(path)

price_cols = ["min_price", "max_price", "modal_price"]
for col in price_cols:
    df[col] = pd.to_numeric(df[col], errors="coerce")

print("\n========== PRICE VALIDATION ==========")

# Check logical price relationships
invalid_order = df[
    (df["min_price"] > df["max_price"]) |
    (df["modal_price"] < df["min_price"]) |
    (df["modal_price"] > df["max_price"])
]

print("\n1. PRICE ORDER ISSUES")
print("Rows where prices are inconsistent:", len(invalid_order))
if not invalid_order.empty:
    print(invalid_order.head(10).to_string(index=False))

# Check unusually low prices
print("\n2. VERY LOW PRICES")
low_prices = df[
    (df[price_cols] <= 1).any(axis=1)
]
print("Rows with a price <= 1:", len(low_prices))
if not low_prices.empty:
    print(low_prices.head(10).to_string(index=False))

# Check price distribution
print("\n3. PRICE DISTRIBUTION")
print(df[price_cols].describe().to_string())

# Check market-level sample counts
print("\n4. RECORDS BY STATE")
print(df.groupby("state").size().sort_values(ascending=False).head(15))

# Check Karnataka coverage
print("\n5. KARNATAKA COMMODITIES")
karnataka = df[df["state"].str.strip().str.lower() == "karnataka"]
print("Karnataka records:", len(karnataka))
print(karnataka["commodity"].value_counts().head(20).to_string())

print("\n========== VALIDATION COMPLETE ==========")
