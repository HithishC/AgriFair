
import pandas as pd
from pathlib import Path

path = Path("data/processed/karnataka_vegetable_inference_history.csv")
df = pd.read_csv(path)

match = df[
    (df["commodity"].str.strip().str.casefold() == "tomato") &
    (df["district"].str.strip().str.casefold() == "kolar") &
    (df["market"].str.strip().str.casefold() == "bangarpet apmc") &
    (df["variety"].str.strip().str.casefold() == "tomato") &
    (df["grade"].str.strip().str.casefold() == "local")
]

print("Matching records:", len(match))
print(
    match[
        ["commodity", "district", "market", "variety",
         "grade", "arrival_date", "modal_price"]
    ].to_string(index=False)
)
