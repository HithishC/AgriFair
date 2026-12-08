def check_fairness(listed_price: float, reference_price: float, crop: str, location: str) -> dict:
    """Transparent rule-based demo checker; not an ML prediction."""
    lower = round(reference_price * 0.90, 2)
    upper = round(reference_price * 1.10, 2)
    if listed_price < lower:
        status = "UNDERPRICED"
        explanation = "The listed price is more than 10% below the illustrative reference price."
    elif listed_price > upper:
        status = "OVERPRICED"
        explanation = "The listed price is more than 10% above the illustrative reference price."
    else:
        status = "FAIR"
        explanation = "The listed price falls within 10% of the illustrative reference price."
    difference = round(((listed_price - reference_price) / reference_price) * 100, 2) if reference_price else None
    return {
        "crop": crop,
        "location": location,
        "listed_price_per_kg": round(listed_price, 2),
        "reference_price_per_kg": round(reference_price, 2),
        "lower_price_per_kg": lower,
        "upper_price_per_kg": upper,
        "difference_percent": difference,
        "status": status,
        "explanation": explanation,
        "data_mode": "DEMO DATA",
        "method": "Rule-based comparison; not an ML prediction",
        "disclaimer": "Illustrative values only. Wholesale mandi prices may differ from retail prices."
    }
