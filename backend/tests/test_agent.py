"""Unit tests for CaféIQ agent tools, period resolution, and mocked Gemini loop."""

import datetime
import json
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import httpx2
import pandas as pd
import pytest
from google.genai._gaos.utils.retries import TemporaryError
from google.genai._interactions_errors import (
    APIConnectionError,
    APITimeoutError,
    InternalServerError,
    RateLimitError,
)
from google.genai.errors import ServerError

from backend import agent_tools as at
from backend import gemini_client as gc
from backend import main as api_main


def make_call(call_id: str, name: str, arguments):
    return SimpleNamespace(type="function_call", id=call_id, name=name, arguments=arguments)


def make_response(steps, output_text=None):
    return SimpleNamespace(steps=steps, output_text=output_text)


# --- resolve_period regression tests ---

def test_resolve_period_anchors_to_november_2026_dataset(use_sample_data):
    """Dataset ending 2026-11-30 resolves 'last month' to November 2026."""
    start, end = at.resolve_period("last month")
    assert start == datetime.date(2026, 11, 1)
    assert end == datetime.date(2026, 11, 30)


@pytest.mark.parametrize(
    "simulated_today",
    [
        datetime.date(2026, 12, 22),  # Running in December 2026
        datetime.date(2027, 1, 15),   # Running after December 2026
        datetime.date(2027, 6, 1),    # Well past dataset end date
    ],
)
def test_resolve_period_stable_regardless_of_system_clock(
    use_sample_data, monkeypatch: pytest.MonkeyPatch, simulated_today: datetime.date
):
    class FakeDate(datetime.date):
        @classmethod
        def today(cls):
            return simulated_today

    monkeypatch.setattr(at, "date", FakeDate)
    start, end = at.resolve_period("last month")
    assert start == datetime.date(2026, 11, 1)
    assert end == datetime.date(2026, 11, 30)


def test_resolve_period_december_reference_date():
    """Verify year-rollover branch when dataset's latest month is December."""
    start, end = at.resolve_period("last month", reference_date=datetime.date(2026, 12, 10))
    assert start == datetime.date(2026, 12, 1)
    assert end == datetime.date(2026, 12, 31)


def test_resolve_period_empty_dataset_raises_value_error(
    monkeypatch: pytest.MonkeyPatch, empty_sales_df: pd.DataFrame
):
    monkeypatch.setattr(api_main, "load_sales_data", lambda: empty_sales_df)
    with pytest.raises(ValueError, match="no sales dates"):
        at.resolve_period("last month")


def test_resolve_period_unsupported_raises_value_error(use_sample_data):
    with pytest.raises(ValueError, match="Unsupported period"):
        at.resolve_period("last year")


# --- All 5 agent tools ---

def test_all_five_tools_on_sample_dataset(use_sample_data):
    outlet_rev = at.get_outlet_revenue("  bandra  ", "last month")
    # Bandra Nov 2026: +4000 + 2700 - 400 = 6300.0 (3 records)
    assert outlet_rev["currency"] == "INR"
    assert outlet_rev["total_revenue"] == 6300.0
    assert outlet_rev["total_records"] == 3
    assert outlet_rev["start_date"] == "2026-11-01"
    assert outlet_rev["end_date"] == "2026-11-30"

    top = at.get_top_products(limit=2)
    assert len(top["products"]) == 2
    assert top["products"][0]["item"] == "Cappuccino"

    cats = at.get_category_sales(period="last month")
    assert cats["currency"] == "INR"
    assert cats["categories"][0]["category"] == "Coffee"

    comp = at.compare_outlets()
    assert comp["top_outlet"] == "Bandra"
    assert len(comp["outlets"]) == 3

    summary = at.get_sales_summary()
    assert summary["total_records"] == 8
    assert summary["total_revenue"] == 14870.0
    assert summary["units_sold"] == 89
    assert summary["earliest_date"] == "2026-10-15"
    assert summary["latest_date"] == "2026-11-30"


def test_tools_handle_invalid_inputs_and_missing_dataset(
    use_sample_data, monkeypatch: pytest.MonkeyPatch
):
    assert "error" in at.get_top_products(limit=0)
    assert "error" in at.get_top_products(limit=True)
    assert "error" in at.get_outlet_revenue("Unknown", "last month")
    assert "error" in at.get_outlet_revenue("Bandra", "last year")
    assert "error" in at.get_category_sales(period="last year")
    assert "error" in at.compare_outlets(period="last decade")
    assert "error" in at.get_sales_summary(outlet="Unknown")

    def _missing():
        raise FileNotFoundError("/secret/sales_cleaned.csv")

    monkeypatch.setattr(api_main, "load_sales_data", _missing)
    assert at.get_outlet_revenue("Bandra", "last month") == {"error": "Sales dataset is unavailable."}
    assert at.get_category_sales(period="last month") == {"error": "Sales dataset is unavailable."}
    assert gc.execute_tool("get_sales_summary", {}) == {"error": "Sales dataset is unavailable."}


# --- Gemini loop, schemas, instructions, and error handling ---

def test_agent_tools_registration_and_instruction_rules():
    expected = {
        "get_outlet_revenue",
        "get_top_products",
        "get_category_sales",
        "compare_outlets",
        "get_sales_summary",
    }
    assert set(gc.AVAILABLE_FUNCTIONS.keys()) == expected
    assert {t["name"] for t in gc.AGENT_TOOLS} == expected

    si = " ".join(gc.SYSTEM_INSTRUCTION.split())
    assert "NEVER claim that two products are frequently purchased together" in si
    assert "discount % = ((combined individual price - proposed combo price) / combined individual price) * 100" in si
    assert "Always evaluate arithmetic and discount calculations" in si
    assert "Indian numbering system" in si
    assert "12,34,567" in si


def test_multi_tool_single_turn_and_multi_round_loop(use_sample_data):
    turn1 = make_response([
        make_call("c1", "compare_outlets", {}),
        make_call("c2", "get_category_sales", {"outlet": "Bandra"}),
    ])
    turn2 = make_response([
        make_call("c3", "get_top_products", {"limit": 1}),
    ])
    turn3 = make_response([], output_text="  Bandra leads; Cappuccino is #1.  ")

    histories = []
    def fake_create(**kwargs):
        histories.append(list(kwargs["input"]))
        return [turn1, turn2, turn3][len(histories) - 1]

    mock_client = MagicMock()
    mock_client.interactions.create.side_effect = fake_create
    with patch.dict("os.environ", {"GEMINI_API_KEY": "test-key"}), \
         patch.object(gc.genai, "Client", return_value=mock_client):
        answer = gc.run_agent("Compare outlets and top item.", max_iterations=5)

    assert answer == "Bandra leads; Cappuccino is #1."
    assert len(histories) == 3

    round2_results = [
        item for item in histories[1] if isinstance(item, dict) and item.get("type") == "function_result"
    ]
    assert [r["call_id"] for r in round2_results] == ["c1", "c2"]
    assert json.loads(round2_results[0]["result"][0]["text"])["top_outlet"] == "Bandra"


def test_execute_tool_edge_cases(use_sample_data):
    assert "error" in gc.execute_tool("nonexistent_tool", {})
    assert "error" in gc.execute_tool("get_sales_summary", "bad-args")
    assert gc.execute_tool("get_sales_summary", None)["total_records"] == 8
    assert "error" in gc.execute_tool("get_outlet_revenue", {"outlet": "Bandra"})


def test_run_agent_validation_empty_response_and_max_iterations():
    with pytest.raises(ValueError):
        gc.run_agent("   ")
    with pytest.raises(ValueError):
        gc.run_agent("hi", max_iterations=0)
    with pytest.raises(ValueError):
        gc.run_agent("hi", max_iterations=True)

    mock_client = MagicMock()
    mock_client.interactions.create.return_value = make_response([], output_text="   ")
    with patch.dict("os.environ", {"GEMINI_API_KEY": "test-key"}), \
         patch.object(gc.genai, "Client", return_value=mock_client):
        assert gc.run_agent("hi") == "No response generated."

    loop_turn = make_response([make_call("x", "nonexistent_tool", {})])
    mock_client.interactions.create.side_effect = [loop_turn, loop_turn]
    with patch.dict("os.environ", {"GEMINI_API_KEY": "test-key"}), \
         patch.object(gc.genai, "Client", return_value=mock_client):
        with pytest.raises(RuntimeError, match="maximum tool-call iterations"):
            gc.run_agent("loop", max_iterations=2)


def test_run_agent_wraps_temporary_and_rate_limit_errors_only():
    fake_req = httpx2.Request("POST", "https://example.invalid")
    fake_res_503 = httpx2.Response(503, text="Unavailable", request=fake_req)
    fake_res_429 = httpx2.Response(429, text="Rate limited", request=fake_req)

    cases = [
        (APIConnectionError(request=fake_req), "unable to reach Gemini"),
        (APITimeoutError(request=fake_req), "unable to reach Gemini"),
        (InternalServerError("err", response=fake_res_503, body=None), "unable to reach Gemini"),
        (RateLimitError("err", response=fake_res_429, body=None), "rate limit"),
        (ServerError(503, {"error": {"message": "down"}}), "unable to reach Gemini"),
        (TemporaryError(fake_res_503), "unable to reach Gemini"),
        (httpx2.NetworkError("drop"), "unable to reach Gemini"),
        (httpx2.ReadTimeout("timeout"), "unable to reach Gemini"),
    ]
    mock_client = MagicMock()
    for exc, expected_msg in cases:
        mock_client.interactions.create.side_effect = exc
        with patch.dict("os.environ", {"GEMINI_API_KEY": "test-key"}), \
             patch.object(gc.genai, "Client", return_value=mock_client):
            with pytest.raises(RuntimeError, match=expected_msg):
                gc.run_agent("hi")

    mock_client.interactions.create.side_effect = KeyboardInterrupt()
    with patch.dict("os.environ", {"GEMINI_API_KEY": "test-key"}), \
         patch.object(gc.genai, "Client", return_value=mock_client):
        with pytest.raises(KeyboardInterrupt):
            gc.run_agent("hi")
