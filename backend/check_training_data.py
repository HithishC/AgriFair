
import pandas as pd

FILE = "data/processed/karnataka_vegetable_training.csv"

df = pd.read_csv(FILE)
df["arrival_date"] = pd.to_datetime(df["arrival_date"])

# Identify repeated observations for the same market,
# crop, date, variety and grade.
keys = [
    "arrival_date",
    "district",
    "market",
    "commodity",
    "variety",
    "grade",
]

duplicates = df[df.duplicated(subset=keys, keep=False)]

print("\n========== DATASET STRUCTURE ==========")

print("Total rows:", len(df))
print("Unique crop-market-date combinations:",
      df[keys].drop_duplicates().shape[0])

print("Rows in repeated groups:", len(duplicates))

print("\nRepeated groups by crop:")
if not duplicates.empty:
    print(duplicates.groupby("commodity").size())
else:
    print("No repeated groups")

# Number of observations per market and crop
print("\nObservations per crop:")
print(df.groupby("commodity").size())

print("\nObservations per market:")
print(df.groupby("market").size().describe())

# Price variation over time
print("\nAverage modal price by year and crop:")
df["year"] = df["arrival_date"].dt.year

print(
    df.groupby(["year", "commodity"])["modal_price"]
    .mean()
    .round(2)
    .to_string()
)

print("\n======================================")
