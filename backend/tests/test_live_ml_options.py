"""Live fairness options must be fresh and prediction-capable."""

from datetime import date

import numpy as np
import pandas as pd
import pytest

from app.services import ml_price_model as service


AS_OF = date(2026, 12, 8)


class FixedModel:
    def predict(self, frame):
        return np.full(len(frame), 2_400.0)


def history_frame():
    rows = []
    combos = [
        ("Tomato", "Kolar", "Bangarpet APMC", "Hybrid", "FAQ", [2200, 2300, 2400]),
        ("Tomato", "Kolar", "Malur APMC", "Local", "FAQ", [1900, 1950, 2000]),
        ("Onion", "Mysuru", "Mysuru APMC", "Red", "Grade A", [1800, 1850, 1900]),
        ("Brinjal", "Chikmagalur", "Chikkamagalore", "Other", "FAQ", [1600, 1650, 1700]),
    ]
    for crop, district, market, variety, grade, prices in combos:
        dates = [date(2024, 12, 18), date(2024, 12, 19), date(2024, 12, 20)] if crop == "Brinjal" else [date(2026, 11, 29), date(2026, 12, 1), date(2026, 12, 2)]
        for arrival_date, modal_price in zip(dates, prices):
            rows.append({
                "commodity": crop, "district": district, "market": market,
                "variety": variety, "grade": grade,
                "arrival_date": pd.Timestamp(arrival_date), "modal_price": modal_price,
            })
    return pd.DataFrame(rows)


@pytest.fixture
def fresh_history(monkeypatch):
    service._eligible_live_combinations.cache_clear()
    monkeypatch.setattr(service, "load_history", history_frame)
    monkeypatch.setattr(service, "load_model", lambda: FixedModel())
    monkeypatch.setattr(service, "get_supported_crops", lambda: [
        "Tomato", "Onion", "Brinjal", "Green Chilli", "Potato"
    ])
    monkeypatch.setattr(service, "today_in_india", lambda: AS_OF)
    yield
    service._eligible_live_combinations.cache_clear()


def test_live_dropdowns_are_cascading_fresh_and_prediction_capable(fresh_history):
    root = service.get_ml_options()
    assert root["supported_crops"] == ["Onion", "Tomato"]

    tomato = service.get_ml_options(crop="tomato")
    assert tomato["districts"] == ["Kolar"]

    district = service.get_ml_options(crop="Tomato", district="Kolar")
    assert district["markets"] == ["Bangarpet APMC", "Malur APMC"]

    market = service.get_ml_options(crop="Tomato", district="Kolar", market="Bangarpet APMC")
    assert market["varieties"] == ["Hybrid"]

    variety = service.get_ml_options(
        crop="Tomato", district="Kolar", market="Bangarpet APMC", variety="Hybrid"
    )
    assert variety["grades"] == ["FAQ"]

    for crop in root["supported_crops"]:
        crop_options = service.get_ml_options(crop=crop)
        for district_name in crop_options["districts"]:
            district_options = service.get_ml_options(crop, district_name)
            for market_name in district_options["markets"]:
                market_options = service.get_ml_options(crop, district_name, market_name)
                for variety_name in market_options["varieties"]:
                    final = service.get_ml_options(crop, district_name, market_name, variety_name)
                    for grade_name in final["grades"]:
                        assert service.has_live_fairness_selection(
                            crop, district_name, market_name, variety_name, grade_name
                        )
                        result = service.check_ml_fairness(
                            crop, district_name, district_name, market_name,
                            variety_name, grade_name, 24,
                        )
                        assert result["prediction_available"] is True
                        assert result["status"] in {"FAIR", "OVERPRICED", "UNDERPRICED"}

    assert not service.has_live_fairness_selection(
        "Brinjal", "Chikmagalur", "Chikkamagalore", "Other", "FAQ"
    )
    assert service.get_ml_options(crop="Not a crop")["districts"] == []
    assert service.get_ml_options(
        crop="Tomato", district="Missing District", market="", variety=""
    )["markets"] == []


def test_historical_dropdowns_keep_full_history_without_live_freshness(fresh_history):
    historical = service.get_historical_ml_options(crop="Brinjal")
    assert historical["districts"] == ["Chikmagalur"]
    historical_market = service.get_historical_ml_options(crop="Brinjal", district="Chikmagalur")
    assert historical_market["markets"] == ["Chikkamagalore"]
    assert not service.get_ml_options(crop="Brinjal")["districts"]


def test_empty_live_data_returns_empty_options(fresh_history, monkeypatch):
    monkeypatch.setattr(service, "load_history", lambda: history_frame().iloc[0:0])
    service._eligible_live_combinations.cache_clear()
    options = service.get_ml_options()
    assert options["supported_crops"] == []
    assert options["districts"] == []
    assert "No recent mandi data" in options["message"]
