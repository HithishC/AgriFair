
import csv
import json
import time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

# Official data.gov.in resource
RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070"
API_URL = f"https://api.data.gov.in/resource/{RESOURCE_ID}"

BATCH_SIZES = [100, 50, 10]
TIMEOUT = 120
MAX_RETRIES = 3
RETRY_DELAY = 5

BASE_DIR = Path(__file__).resolve().parent
PROJECT_DIR = BASE_DIR.parent

OUTPUT_DIR = BASE_DIR / "data" / "raw"
OUTPUT_FILE = OUTPUT_DIR / "mandi_prices_latest.csv"

FIELDS = [
    "state",
    "district",
    "market",
    "commodity",
    "variety",
    "grade",
    "arrival_date",
    "min_price",
    "max_price",
    "modal_price",
]


def load_api_key():
    env_files = [
        BASE_DIR / ".env",
        PROJECT_DIR / ".env",
    ]

    for env_file in env_files:
        if env_file.exists():
            for line in env_file.read_text(encoding="utf-8").splitlines():
                line = line.strip()

                if line.startswith("DATA_GOV_IN_API_KEY="):
                    return line.split("=", 1)[1].strip().strip('"').strip("'")

    raise RuntimeError(
        "DATA_GOV_IN_API_KEY was not found in backend/.env or project .env"
    )


def fetch_batch(api_key, offset, limit):
    params = {
        "api-key": api_key,
        "format": "json",
        "offset": offset,
        "limit": limit,
    }

    url = f"{API_URL}?{urlencode(params)}"

    request = Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "AgriFair-Student-Project/1.0",
        },
    )

    with urlopen(request, timeout=TIMEOUT) as response:
        data = json.loads(response.read().decode("utf-8"))

    if data.get("status") != "ok":
        raise RuntimeError(f"API response was not OK: {data}")

    records = data.get("records") or []
    total = int(data.get("total") or 0)

    return records, total


def save_records(records):
    if not records:
        return

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    with OUTPUT_FILE.open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.DictWriter(
            file,
            fieldnames=FIELDS,
            extrasaction="ignore",
        )
        writer.writeheader()
        writer.writerows(records)


def main():
    print("=" * 55)
    print("AgriFair Government Mandi Data Downloader")
    print("=" * 55)

    api_key = load_api_key()
    all_records = []
    offset = 0
    reported_total = None

    try:
        while True:
            batch_records = None
            successful_batch_size = None

            # Try progressively smaller batches if the API returns nothing.
            for batch_size in BATCH_SIZES:
                for attempt in range(1, MAX_RETRIES + 1):
                    try:
                        print(
                            f"\nFetching offset {offset}, "
                            f"limit {batch_size}, "
                            f"attempt {attempt}/{MAX_RETRIES}..."
                        )

                        records, current_total = fetch_batch(
                            api_key,
                            offset,
                            batch_size,
                        )

                        if current_total:
                            reported_total = current_total

                        if records:
                            batch_records = records
                            successful_batch_size = batch_size
                            break

                        print("API returned an empty batch.")

                    except Exception as error:
                        print(f"Request failed: {error}")

                    if attempt < MAX_RETRIES:
                        time.sleep(RETRY_DELAY)

                if batch_records is not None:
                    break

                print(f"Trying a smaller batch instead of {batch_size}.")

            if batch_records is None:
                raise RuntimeError(
                    f"No records returned at offset {offset} "
                    "after retries and smaller batch attempts."
                )

            all_records.extend(batch_records)
            offset += len(batch_records)

            # Save progress after every successful batch.
            save_records(all_records)

            print(
                f"Downloaded {len(all_records)} records so far. "
                f"Latest batch: {len(batch_records)}."
            )

            print(f"API reported total: {reported_total}")

            if reported_total and offset >= reported_total:
                print("\nReached the API-reported total.")
                break

            if len(batch_records) < successful_batch_size:
                print(
                    "\nThe API returned fewer records than requested. "
                    "Checking the next offset before deciding completion."
                )

    except KeyboardInterrupt:
        print("\nDownload interrupted by user.")

    except Exception as error:
        print(f"\nDownload stopped: {error}")

    finally:
        if all_records:
            save_records(all_records)

        print("\n" + "=" * 55)
        print("DOWNLOAD SUMMARY")
        print("=" * 55)
        print(f"Records saved: {len(all_records)}")
        print(f"API-reported total: {reported_total}")
        print(f"File: {OUTPUT_FILE}")

        if reported_total and len(all_records) >= reported_total:
            print("Status: Download reached the reported total.")
        else:
            print("Status: PARTIAL or unverified download.")
            print("Do not treat this file as a complete dataset yet.")


if __name__ == "__main__":
    main()
