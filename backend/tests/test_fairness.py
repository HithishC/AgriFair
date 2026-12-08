from app.services.fairness import check_fairness

def test_fair_price():
    result = check_fairness(22, 22, "Tomato", "Mysuru")
    assert result["status"] == "FAIR"

def test_underpriced():
    result = check_fairness(15, 22, "Tomato", "Mysuru")
    assert result["status"] == "UNDERPRICED"

def test_overpriced():
    result = check_fairness(30, 22, "Tomato", "Mysuru")
    assert result["status"] == "OVERPRICED"
