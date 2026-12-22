"""Integration tests for all 14 FastAPI endpoints, validation, errors, and CORS."""

from unittest.mock import patch

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from backend import main as api_main

# Sample dataset totals from conftest.SAMPLE_ROWS:
# rev = 2000 + 750 + 4000 + 2700 + 1920 + 1260 - 400 + 2640 = 14870.0
# qty = 10 + 5 + 20 + 30 + 8 + 6 - 2 + 12 = 89
EXPECTED_TOTAL_REVENUE = 14870.0
EXPECTED_TOTAL_UNITS = 89
EXPECTED_TOTAL_RECORDS = 8


def test_root_and_health(client: TestClient):
    root = client.get("/")
    assert root.status_code == 200
    assert root.json()["app"] == "CaféIQ"

    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "healthy"


def test_unfiltered_endpoints_reconcile(client: TestClient, use_sample_data):
    summary = client.get("/sales/summary").json()
    kpis = client.get("/sales/kpis").json()
    items = client.get("/sales/items").json()["items"]
    categories = client.get("/sales/categories").json()["categories"]
    outlets = client.get("/sales/outlets").json()["outlets"]
    monthly = client.get("/sales/trends?period=monthly").json()
    daily = client.get("/sales/trends?period=daily").json()

    assert summary["total_records"] == EXPECTED_TOTAL_RECORDS
    assert summary["total_revenue"] == EXPECTED_TOTAL_REVENUE
    assert summary["total_units_sold"] == EXPECTED_TOTAL_UNITS
    assert summary["earliest_date"] == "2026-10-15"
    assert summary["latest_date"] == "2026-11-30"
    assert summary["outlets"] == ["Bandra", "Indiranagar", "Koregaon Park"]

    assert kpis["total_revenue"] == EXPECTED_TOTAL_REVENUE
    assert kpis["units_sold"] == EXPECTED_TOTAL_UNITS
    assert kpis["average_item_price"] == round(EXPECTED_TOTAL_REVENUE / EXPECTED_TOTAL_UNITS, 2)
    assert kpis["top_outlet"]["name"] == "Bandra"
    assert kpis["top_outlet"]["revenue"] == 8300.0

    assert round(sum(i["total_revenue"] for i in items), 2) == EXPECTED_TOTAL_REVENUE
    assert sum(i["units_sold"] for i in items) == EXPECTED_TOTAL_UNITS

    assert round(sum(c["total_revenue"] for c in categories), 2) == EXPECTED_TOTAL_REVENUE
    assert sum(c["units_sold"] for c in categories) == EXPECTED_TOTAL_UNITS

    assert round(sum(o["total_revenue"] for o in outlets), 2) == EXPECTED_TOTAL_REVENUE
    assert sum(o["units_sold"] for o in outlets) == EXPECTED_TOTAL_UNITS

    assert monthly["period"] == "monthly"
    assert [t["date"] for t in monthly["trends"]] == ["2026-10", "2026-11"]
    assert round(sum(t["total_revenue"] for t in monthly["trends"]), 2) == EXPECTED_TOTAL_REVENUE

    assert daily["period"] == "daily"
    assert round(sum(t["total_revenue"] for t in daily["trends"]), 2) == EXPECTED_TOTAL_REVENUE


def test_filtered_endpoints_combined_case_whitespace_and_inclusive_bounds(
    client: TestClient, use_sample_data
):
    params = {
        "outlet": "  bandra  ",
        "city": " mumbai ",
        "category": " COFFEE ",
        "start_date": "2026-11-01",
        "end_date": "2026-11-20",
    }
    # Matches 2026-11-01 (+4000, +20) and 2026-11-20 refund (-400, -2) => 3600.0, 18 units
    f_sum = client.get("/sales/filtered-summary", params=params).json()
    f_items = client.get("/sales/filtered-items", params=params).json()
    f_cats = client.get("/sales/filtered-categories", params=params).json()
    f_outlets = client.get("/sales/filtered-outlets", params=params).json()
    f_trends = client.get("/sales/filtered-trends", params={**params, "period": "daily"}).json()

    assert f_sum["total_records"] == 2
    assert f_sum["total_revenue"] == 3600.0
    assert f_sum["total_units_sold"] == 18
    assert f_sum["filters_applied"]["outlet"] == "bandra"

    assert len(f_items["items"]) == 1 and f_items["items"][0]["total_revenue"] == 3600.0
    assert f_items["items"][0]["average_selling_price"] == 200.0
    assert f_cats["categories"][0]["revenue_share"] == 100.0
    assert f_outlets["outlets"][0]["total_revenue"] == 3600.0
    assert [t["date"] for t in f_trends["trends"]] == ["2026-11-01", "2026-11-20"]


def test_filtered_no_match_returns_empty_not_error(client: TestClient, use_sample_data):
    params = {"outlet": "NoSuchOutlet"}
    assert client.get("/sales/filtered-summary", params=params).json()["total_records"] == 0
    assert client.get("/sales/filtered-items", params=params).json()["items"] == []
    assert client.get("/sales/filtered-categories", params=params).json()["categories"] == []
    assert client.get("/sales/filtered-outlets", params=params).json()["outlets"] == []
    assert client.get("/sales/filtered-trends", params=params).json()["trends"] == []


@pytest.mark.parametrize(
    "path",
    [
        "/sales/filtered-summary",
        "/sales/filtered-items",
        "/sales/filtered-categories",
        "/sales/filtered-outlets",
        "/sales/filtered-trends",
    ],
)
def test_invalid_date_range_and_format_return_422(client: TestClient, path: str):
    bad_range = client.get(path, params={"start_date": "2026-12-01", "end_date": "2026-11-01"})
    assert bad_range.status_code == 422

    bad_format = client.get(path, params={"start_date": "not-a-date"})
    assert bad_format.status_code == 422


def test_invalid_trends_period_returns_422(client: TestClient):
    assert client.get("/sales/trends", params={"period": "weekly"}).status_code == 422
    assert client.get("/sales/filtered-trends", params={"period": "quarterly"}).status_code == 422


def test_empty_dataset_and_nan_safety(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, empty_sales_df: pd.DataFrame
):
    monkeypatch.setattr(api_main, "load_sales_data", lambda: empty_sales_df)
    assert client.get("/sales/summary").json()["total_records"] == 0
    assert client.get("/sales/kpis").json()["top_outlet"]["name"] is None
    assert client.get("/sales/items").json()["items"] == []
    assert client.get("/sales/categories").json()["categories"] == []
    assert client.get("/sales/outlets").json()["outlets"] == []
    assert client.get("/sales/trends").json()["trends"] == []

    # All-NaN revenue/date row must still serialize as strict JSON
    nan_df = pd.DataFrame([
        {"date": float("nan"), "outlet": "Bandra", "city": "Mumbai", "item": "Latte", "category": "Coffee", "qty": 0.0, "unit_price": 0.0, "revenue": float("nan")}
    ])
    monkeypatch.setattr(api_main, "load_sales_data", lambda: nan_df)
    summary = client.get("/sales/summary").json()
    assert summary["average_revenue_per_record"] == 0.0
    assert summary["earliest_date"] is None
    assert summary["latest_date"] is None


@pytest.mark.parametrize(
    "path",
    [
        "/sales/summary",
        "/sales/kpis",
        "/sales/items",
        "/sales/categories",
        "/sales/outlets",
        "/sales/trends",
        "/sales/filtered-summary",
        "/sales/filtered-items",
        "/sales/filtered-categories",
        "/sales/filtered-outlets",
        "/sales/filtered-trends",
    ],
)
def test_missing_csv_returns_sanitized_500(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, path: str
):
    def _raise_missing():
        raise FileNotFoundError("/Users/secret/data/processed/sales_cleaned.csv")

    monkeypatch.setattr(api_main, "load_sales_data", _raise_missing)
    resp = client.get(path)
    assert resp.status_code == 500
    assert resp.json()["detail"] == "Sales dataset is unavailable."
    assert "/Users/" not in resp.text


def test_agent_endpoint_valid_invalid_and_sanitized_errors(client: TestClient):
    with patch.object(api_main, "run_agent", return_value="Bandra leads.") as mock_run:
        ok = client.post("/agent/ask", json={"prompt": "  Top outlet?  "})
        assert ok.status_code == 200
        assert ok.json() == {"answer": "Bandra leads."}
        mock_run.assert_called_once_with("Top outlet?")

    for bad_payload in ({"prompt": ""}, {"prompt": "   "}, {}):
        assert client.post("/agent/ask", json=bad_payload).status_code == 422

    with patch.object(api_main, "run_agent", side_effect=ValueError("bad prompt")):
        assert client.post("/agent/ask", json={"prompt": "hi"}).status_code == 422

    for raw_err, expected in (
        ("CaféIQ has temporarily hit Gemini's rate limit.", "rate limit"),
        ("CaféIQ is temporarily unable to reach Gemini.", "unable to reach Gemini"),
        ("Agent reached its maximum tool-call iterations.", "allowed steps"),
        ("GEMINI_API_KEY=sk-secret /Users/private", "temporarily unavailable"),
    ):
        with patch.object(api_main, "run_agent", side_effect=RuntimeError(raw_err)):
            resp = client.post("/agent/ask", json={"prompt": "hi"})
            assert resp.status_code == 503
            assert expected in resp.json()["detail"]
            assert "sk-secret" not in resp.text and "/Users/" not in resp.text


def test_cors_allows_dev_origins_and_blocks_unknown_origin(client: TestClient):
    for origin in ("http://localhost:5173", "http://127.0.0.1:5173"):
        resp = client.options(
            "/agent/ask",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        assert resp.status_code == 200
        assert resp.headers.get("access-control-allow-origin") == origin

    blocked = client.options(
        "/agent/ask",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert "access-control-allow-origin" not in blocked.headers


def test_agent_prompt_length_limit_and_cors_env_parser(client: TestClient):
    oversized = client.post("/agent/ask", json={"prompt": "a" * 2001})
    assert oversized.status_code == 422

    # Wildcard '*' is stripped; falls back to dev defaults if nothing valid remains
    assert api_main._parse_allowed_origins("*") == api_main.DEFAULT_ALLOWED_ORIGINS
    assert api_main._parse_allowed_origins("https://app.cafeiq.example/, *") == [
        "https://app.cafeiq.example"
    ]
