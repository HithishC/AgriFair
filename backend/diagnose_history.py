
import pandas as pd
from pathlib import Path

BASE = Path(__file__).resolve().parent

files = {
    "Original": BASE / "data/processed/karnataka_vegetable_training.csv",
    "Updated": BASE / "data/processed/karnataka_vegetable_inference_history.csv"
}

for name, path in files.items():
    df = pd.read_csv(path, dtype={"arrival_date": "string"})

    dates = pd.to_datetime(
        df["arrival_date"],
        format="mixed",
        errors="coerce"
    )

    print(f"\n========== {name.upper()} DATA ==========")
    print("Rows:", len(df))
    print("Missing dates:", dates.isna().sum())
    print("Valid dates:", dates.notna().sum())

    if dates.notna().any():
        print("Earliest date:", dates.min())
        print("Latest date:", dates.max())

    print("Unique dates:", dates.nunique())

    print("\nInvalid date examples:")
    print(df.loc[dates.isna(), "arrival_date"].head(15).to_list())

    print("\nRows per crop:")
    print(df["commodity"].value_counts().to_string())

    print("\nDuplicate observation keys:")

    keys = [
        "commodity", "district", "market",
        "variety", "grade", "arrival_date"
    ]

    print(df.duplicated(subset=keys).sum())

print("\n========== CHECK COMPLETE ==========")
