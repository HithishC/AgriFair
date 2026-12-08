
import pandas as pd
from pathlib import Path

BASE = Path(__file__).resolve().parent

recent_file = BASE / "data/raw/mandi_prices_latest.csv"
history_file = BASE / "data/processed/karnataka_vegetable_training.csv"

recent = pd.read_csv(recent_file)
history = pd.read_csv(history_file)

supported = ["Tomato", "Brinjal", "Green Chilli", "Onion", "Potato"]

keys = ["commodity", "district", "market", "variety", "grade"]

def clean(df):
    df = df.copy()

    for col in keys:
        df[col] = df[col].fillna("").astype(str).str.strip().str.casefold()

    return df

recent = recent[
    recent["state"].astype(str).str.strip().str.casefold()
    .isin(["karnataka", "karnatak"])
].copy()

recent = recent[
    recent["commodity"].astype(str).str.strip().isin(supported)
].copy()

recent = clean(recent)
history = clean(history)

recent_keys = set(map(tuple, recent[keys].values))
history_keys = set(map(tuple, history[keys].values))

matches = recent_keys.intersection(history_keys)

print("\n========== RECENT DATA OVERLAP ==========")
print("Recent supported-crop records:", len(recent))
print("Unique recent combinations:", len(recent_keys))
print("Historical combinations:", len(history_keys))
print("Exact matching combinations:", len(matches))

print("\n========== MATCHING RECENT RECORDS ==========")

if matches:
    matched = recent[
        recent[keys].apply(tuple, axis=1).isin(matches)
    ]

    print(
        matched[
            keys + ["arrival_date", "modal_price"]
        ].to_string(index=False)
    )
else:
    print("No exact matches found.")

print("\n========== RECENT TOMATO RECORDS ==========")

print(
    recent[
        recent["commodity"].eq("tomato")
    ][keys + ["arrival_date", "modal_price"]]
    .to_string(index=False)
)

print("\n========== ANALYSIS COMPLETE ==========")
