
from pathlib import Path
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent
INPUT_FILE = BASE_DIR / "data" / "raw" / "9ef84268-d588-465a-a308-a864a43d0070.csv"
OUTPUT_DIR = BASE_DIR / "data" / "processed"
OUTPUT_FILE = OUTPUT_DIR / "mandi_prices_cleaned.csv"

def main():
    print("Loading mandi data...")
    df = pd.read_csv(INPUT_FILE)

    # Clean column names
    df.columns = df.columns.str.strip()

    # Convert prices to numeric values
    price_columns = [
        "Min_x0020_Price",
        "Max_x0020_Price",
        "Modal_x0020_Price",
    ]

    for column in price_columns:
        df[column] = pd.to_numeric(df[column], errors="coerce")

    # Remove incomplete or invalid price records
    df = df.dropna(subset=[
        "State", "District", "Market", "Commodity",
        "Arrival_Date", "Modal_x0020_Price"
    ])

    df = df[df["Modal_x0020_Price"] > 0]

    # Normalize text fields
    for column in ["State", "District", "Market", "Commodity",
                   "Variety", "Grade"]:
        df[column] = df[column].astype(str).str.strip()

    # Parse dates (day/month/year format)
    df["Arrival_Date"] = pd.to_datetime(
        df["Arrival_Date"], dayfirst=True, errors="coerce"
    )
    df = df.dropna(subset=["Arrival_Date"])

    # Save cleaned data
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUTPUT_FILE, index=False)

    print("\nData preparation complete!")
    print("Cleaned records:", len(df))
    print("Unique commodities:", df["Commodity"].nunique())
    print("Unique markets:", df["Market"].nunique())
    print("States:", df["State"].nunique())
    print("Date range:", df["Arrival_Date"].min(), "to",
          df["Arrival_Date"].max())
    print("Saved to:", OUTPUT_FILE)

if __name__ == "__main__":
    main()
