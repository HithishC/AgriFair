
from pathlib import Path
import pandas as pd
import requests

BASE_URL = (
    "https://huggingface.co/datasets/"
    "DHIVAKARNAIDUSUNKARI/"
    "mandi-india-daily-prices-2001-2026/"
    "resolve/main/data/mandi_daily_by_year/"
)

YEARS = [2022, 2023, 2024, 2025, 2026]

DATA_DIR = Path("data")
RAW_DIR = DATA_DIR / "raw" / "historical"
OUTPUT_DIR = DATA_DIR / "processed"

RAW_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

all_karnataka = []

for year in YEARS:
    filename = f"mandi_daily_{year}.parquet"
    file_path = RAW_DIR / filename
    url = BASE_URL + filename

    print(f"\nDownloading {year}...")

    if not file_path.exists():
        response = requests.get(url, stream=True, timeout=300)
        response.raise_for_status()

        with open(file_path, "wb") as file:
            for chunk in response.iter_content(chunk_size=1024 * 1024):
                if chunk:
                    file.write(chunk)

        print(f"Saved: {file_path}")
    else:
        print(f"Using existing file: {file_path}")

    print(f"Reading {year} data...")
    df = pd.read_parquet(file_path)

    # Keep Karnataka records only
    df["State"] = df["State"].astype(str).str.strip()

    karnataka = df[
        df["State"].str.casefold() == "karnataka"
    ].copy()

    print(f"Karnataka records in {year}: {len(karnataka)}")

    all_karnataka.append(karnataka)

if not all_karnataka:
    raise RuntimeError("No Karnataka data was downloaded.")

result = pd.concat(all_karnataka, ignore_index=True)

# Standardize column names
result.columns = [
    column.strip().lower()
    for column in result.columns
]

# Normalize date
result["arrival_date"] = pd.to_datetime(
    result["arrival_date"], errors="coerce"
)

# Remove records without essential information
result = result.dropna(
    subset=[
        "arrival_date",
        "commodity",
        "market",
        "modal_price"
    ]
)

# Remove exact duplicate records
result = result.drop_duplicates()

output_file = (
    OUTPUT_DIR / "karnataka_mandi_history_2022_2026.csv"
)

result.to_csv(output_file, index=False)

print("\n========== DOWNLOAD SUMMARY ==========")
print("Total Karnataka records:", len(result))
print("Unique districts:", result["district"].nunique())
print("Unique markets:", result["market"].nunique())
print("Unique commodities:", result["commodity"].nunique())
print("Date range:")
print(result["arrival_date"].min(), "to", result["arrival_date"].max())
print("Output:", output_file)
print("======================================")
