
import pandas as pd
from pathlib import Path

path = Path(__file__).parent / "data" / "raw" / "mandi_prices_latest.csv"
df = pd.read_csv(path)

ka = df[
    df["state"].str.strip().str.lower() == "karnataka"
].copy()

print("\n========== KARNATAKA MARKET ANALYSIS ==========")

print("\n1. DISTRICTS")
print(ka["district"].value_counts().to_string())

print("\n2. MARKETS")
print(ka["market"].value_counts().to_string())

print("\n3. COMMODITIES")
print(ka["commodity"].value_counts().to_string())

print("\n4. TOMATO RECORDS")
tomato = ka[
    ka["commodity"].str.strip().str.lower() == "tomato"
]
print(tomato[
    ["district", "market", "variety", "min_price",
     "max_price", "modal_price", "arrival_date"]
].to_string(index=False))

print("\n5. SAMPLE KARNATAKA RECORDS")
print(ka.head(15).to_string(index=False))

print("\n========== ANALYSIS COMPLETE ==========")
