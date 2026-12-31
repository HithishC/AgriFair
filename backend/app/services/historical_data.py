"""Read-only processed mandi history plus append-only user CSV observations."""

from functools import lru_cache
from io import BytesIO
from pathlib import Path
import re

import pandas as pd

from app.database import connect, transaction
from app.services.ml_price_model import parse_arrival_dates


BASE_DIR = Path(__file__).resolve().parents[2]
PROCESSED_PATH = BASE_DIR / "data" / "processed" / "karnataka_mandi_history_2022_2026.csv"
MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_UPLOAD_ROWS = 100_000

REQUIRED = ("district", "market", "commodity", "arrival_date", "modal_price")
ALIASES = {
    "state": {"state", "statename"},
    "district": {"district", "districtname"},
    "market": {"market", "marketname", "apmc"},
    "commodity": {"commodity", "crop", "commodityname", "cropname"},
    "variety": {"variety", "varietyname"},
    "grade": {"grade", "quality"},
    "arrival_date": {"arrivaldate", "arrivedate", "date", "observationdate"},
    "modal_price": {"modalprice", "modalrate", "price", "priceperquintal", "modalpriceperquintal", "modalx0020price", "modalpricersquintal", "modalpriceinrsperquintal"},
}


def _column_key(value):
    return re.sub(r"[^a-z0-9]", "", str(value).casefold())


@lru_cache(maxsize=1)
def load_processed_history():
    """Load and validate the shipped full mandi CSV once; never mutate it."""
    if not PROCESSED_PATH.exists():
        raise FileNotFoundError(f"Processed historical mandi data not found: {PROCESSED_PATH}")
    frame = pd.read_csv(PROCESSED_PATH, low_memory=False)
    column_map = {_column_key(column): column for column in frame.columns}
    resolved = {}
    for canonical, aliases in ALIASES.items():
        source = next((column_map[key] for key in aliases if key in column_map), None)
        if source is not None:
            resolved[canonical] = source
    missing = [key for key in REQUIRED if key not in resolved]
    if missing:
        raise ValueError(f"Processed history is missing required columns: {', '.join(missing)}")

    result = pd.DataFrame(index=frame.index)
    for canonical in ALIASES:
        source = resolved.get(canonical)
        if source is None:
            result[canonical] = "Unknown" if canonical in {"state", "variety", "grade"} else None
        else:
            result[canonical] = frame[source]
    result["arrival_date"] = parse_arrival_dates(result["arrival_date"])
    result["modal_price"] = pd.to_numeric(result["modal_price"], errors="coerce")
    for column in ("state", "district", "market", "commodity", "variety", "grade"):
        result[column] = result[column].fillna("Unknown").astype(str).str.strip()
        result.loc[result[column].eq(""), column] = "Unknown"
    result = result.dropna(subset=["arrival_date", "modal_price"])
    result = result[result["modal_price"] > 0].copy()
    result["arrival_date"] = result["arrival_date"].dt.strftime("%Y-%m-%d")
    return result.reset_index(drop=True)


def _uploaded_frame():
    with connect() as connection:
        rows = connection.execute(
            """SELECT state, district, market, commodity, variety, grade,
                      arrival_date, modal_price
               FROM historical_price_uploads"""
        ).fetchall()
    if not rows:
        return pd.DataFrame(columns=[*ALIASES])
    return pd.DataFrame([dict(row) for row in rows])


def _combine_history(processed, uploaded):
    """Combine history without letting empty frames affect pandas dtype inference."""
    non_empty = [frame for frame in (processed, uploaded) if not frame.empty]
    if not non_empty:
        return processed.copy() if len(processed.columns) else uploaded.copy()
    if len(non_empty) == 1:
        return non_empty[0].copy()
    return pd.concat(non_empty, ignore_index=True)


def _base_keys(frame):
    return set(map(tuple, frame[["state", "district", "market", "commodity", "variety", "grade", "arrival_date", "modal_price"]].itertuples(index=False, name=None)))


def historical_summary():
    frame = load_processed_history()
    uploaded = _uploaded_frame()
    combined = _combine_history(frame, uploaded).drop_duplicates(
        subset=["state", "district", "market", "commodity", "variety", "grade", "arrival_date", "modal_price"]
    )
    if combined.empty:
        return {"usable_records": 0, "crops": 0, "markets": 0, "latest_date": None, "source": str(PROCESSED_PATH.name), "options": {"crops": []}}
    return {
        "usable_records": int(len(combined)),
        "crops": int(combined["commodity"].nunique()),
        "markets": int(combined["market"].nunique()),
        "latest_date": str(combined["arrival_date"].max()),
        "earliest_date": str(combined["arrival_date"].min()),
        "uploaded_records": int(len(uploaded)),
        "source": PROCESSED_PATH.name,
        "price_unit": "INR/kg (display); source records stored as INR/quintal",
        "options": {"crops": sorted(combined["commodity"].dropna().unique().tolist(), key=str.casefold)},
    }


def historical_options(crop=None, district=None):
    frame = _combine_history(load_processed_history(), _uploaded_frame())
    if crop:
        frame = frame[frame["commodity"].str.casefold() == crop.strip().casefold()]
    result = {"crops": sorted(frame["commodity"].dropna().unique().tolist(), key=str.casefold)}
    if crop:
        result["districts"] = sorted(frame["district"].dropna().unique().tolist(), key=str.casefold)
    if crop and district:
        subset = frame[frame["district"].str.casefold() == district.strip().casefold()]
        result["markets"] = sorted(subset["market"].dropna().unique().tolist(), key=str.casefold)
    return result


def historical_prices(*, crop=None, district=None, market=None, from_date=None, to_date=None):
    frame = _combine_history(load_processed_history(), _uploaded_frame())
    for column, value in (("commodity", crop), ("district", district), ("market", market)):
        if value:
            frame = frame[frame[column].str.casefold() == value.strip().casefold()]
    if from_date:
        frame = frame[frame["arrival_date"] >= from_date.isoformat()]
    if to_date:
        frame = frame[frame["arrival_date"] <= to_date.isoformat()]
    frame = frame.drop_duplicates(
        subset=["state", "district", "market", "commodity", "variety", "grade", "arrival_date", "modal_price"]
    )
    if frame.empty:
        return {"records": [], "count": 0, "source_unit": "INR/quintal", "display_unit": "INR/kg"}
    daily = frame.groupby("arrival_date", as_index=False).agg(
        modal_price=("modal_price", "mean"),
        low_price=("modal_price", "min"),
        high_price=("modal_price", "max"),
        observations=("modal_price", "size"),
    ).sort_values("arrival_date")
    records = [{
        "date": row.arrival_date,
        "actual_price_per_kg": round(float(row.modal_price) / 100, 2),
        "low_price_per_kg": round(float(row.low_price) / 100, 2),
        "high_price_per_kg": round(float(row.high_price) / 100, 2),
        "observations": int(row.observations),
    } for row in daily.itertuples(index=False)]
    return {"records": records, "count": len(records), "source_unit": "INR/quintal", "display_unit": "INR/kg"}


def _mapped_upload(raw):
    columns = {_column_key(column): column for column in raw.columns}
    mapping = {}
    for canonical, aliases in ALIASES.items():
        source = next((columns[key] for key in aliases if key in columns), None)
        if source is not None:
            mapping[canonical] = source
    missing = [column for column in REQUIRED if column not in mapping]
    if missing:
        raise ValueError("Required CSV columns not found: " + ", ".join(missing) + ". Accepted names include crop/commodity, arrival_date/date and modal_price.")
    return mapping


def import_historical_csv(content: bytes, filename: str, price_unit: str, uploaded_by: int):
    if not content:
        raise ValueError("Choose a non-empty CSV file.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise ValueError("CSV uploads must be 15 MB or smaller.")
    if not filename.casefold().endswith(".csv"):
        raise ValueError("Upload a CSV file with a .csv extension.")
    if price_unit not in {"INR_PER_QUINTAL", "INR_PER_KG"}:
        raise ValueError("Choose whether modal prices are INR per quintal or INR per kg.")
    try:
        raw = pd.read_csv(BytesIO(content), encoding="utf-8-sig", low_memory=False)
    except (UnicodeDecodeError, pd.errors.ParserError, pd.errors.EmptyDataError) as error:
        raise ValueError(f"Could not read this CSV: {error}") from error
    if raw.empty:
        raise ValueError("The CSV has a header but no data rows.")
    if len(raw) > MAX_UPLOAD_ROWS:
        raise ValueError(f"A file may contain at most {MAX_UPLOAD_ROWS:,} rows per upload.")
    mapping = _mapped_upload(raw)
    cleaned = pd.DataFrame(index=raw.index)
    for column in ALIASES:
        source = mapping.get(column)
        default = "Karnataka" if column == "state" else "Unknown"
        cleaned[column] = raw[source] if source is not None else (default if column in {"state", "variety", "grade"} else None)
    cleaned["arrival_date"] = parse_arrival_dates(cleaned["arrival_date"])
    cleaned["modal_price"] = pd.to_numeric(cleaned["modal_price"], errors="coerce")
    if price_unit == "INR_PER_KG":
        cleaned["modal_price"] = cleaned["modal_price"] * 100
    for column in ("state", "district", "market", "commodity", "variety", "grade"):
        cleaned[column] = cleaned[column].fillna("Unknown").astype(str).str.strip()
    invalid = cleaned[cleaned["arrival_date"].isna() | cleaned["modal_price"].isna() | (cleaned["modal_price"] <= 0) | cleaned[["district", "market", "commodity"]].eq("").any(axis=1)]
    if not invalid.empty:
        sample = ", ".join(str(int(index) + 2) for index in invalid.index[:8])
        suffix = "" if len(invalid) <= 8 else ", …"
        raise ValueError(f"{len(invalid)} row(s) have an invalid date, crop/location, or positive modal price. Check CSV lines {sample}{suffix}; nothing was imported.")
    cleaned["arrival_date"] = cleaned["arrival_date"].dt.strftime("%Y-%m-%d")
    for column in ("state", "district", "market", "commodity", "variety", "grade"):
        cleaned.loc[cleaned[column].eq(""), column] = "Unknown"

    keys = ["state", "district", "market", "commodity", "variety", "grade", "arrival_date", "modal_price"]
    base = load_processed_history()
    existing_base = _base_keys(base)
    candidates = cleaned.drop_duplicates(subset=keys, keep="first")
    base_duplicates = sum(tuple(row) in existing_base for row in candidates[keys].itertuples(index=False, name=None))
    records = candidates.to_dict(orient="records")
    source_name = Path(filename).name[:255]
    inserted = 0
    with transaction(immediate=True) as connection:
        for row in records:
            if tuple(row[key] for key in keys) in existing_base:
                continue
            cursor = connection.execute(
                """INSERT OR IGNORE INTO historical_price_uploads
                   (state, district, market, commodity, variety, grade,
                    arrival_date, modal_price, uploaded_by, source_filename)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (*(row[key] for key in keys), uploaded_by, source_name),
            )
            inserted += cursor.rowcount
    duplicates = len(raw) - inserted
    return {
        "success": True,
        "filename": source_name,
        "rows_read": int(len(raw)),
        "records_imported": inserted,
        "duplicate_records_skipped": duplicates,
        "duplicates_already_in_processed_data": base_duplicates,
        "first_record_date": str(cleaned["arrival_date"].min()),
        "last_record_date": str(cleaned["arrival_date"].max()),
        "price_unit_stored": "INR/quintal",
        "message": f"Imported {inserted} new historical record(s); skipped {duplicates} duplicate(s).",
    }
