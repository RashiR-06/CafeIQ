"""Shared pytest fixtures for isolated CaféIQ backend tests."""

from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from backend import data_loader
from backend import main as api_main


SAMPLE_ROWS = [
    # October 2026
    {"date": "2026-10-15", "outlet": "Bandra", "city": "Mumbai", "item": "Cappuccino", "category": "Coffee", "qty": 10.0, "unit_price": 200.0, "revenue": 2000.0},
    {"date": "2026-10-15", "outlet": "Koregaon Park", "city": "Pune", "item": "Croissant", "category": "Bakery", "qty": 5.0, "unit_price": 150.0, "revenue": 750.0},
    # November 2026 (latest dataset month)
    {"date": "2026-11-01", "outlet": "Bandra", "city": "Mumbai", "item": "Cappuccino", "category": "Coffee", "qty": 20.0, "unit_price": 200.0, "revenue": 4000.0},
    {"date": "2026-11-01", "outlet": "Bandra", "city": "Mumbai", "item": "Masala Chai", "category": "Tea", "qty": 30.0, "unit_price": 90.0, "revenue": 2700.0},
    {"date": "2026-11-15", "outlet": "Koregaon Park", "city": "Pune", "item": "Cold Brew", "category": "Coffee", "qty": 8.0, "unit_price": 240.0, "revenue": 1920.0},
    {"date": "2026-11-15", "outlet": "Koregaon Park", "city": "Pune", "item": "Veg Sandwich", "category": "Food", "qty": 6.0, "unit_price": 210.0, "revenue": 1260.0},
    # Preserved refund / negative transaction
    {"date": "2026-11-20", "outlet": "Bandra", "city": "Mumbai", "item": "Cappuccino", "category": "Coffee", "qty": -2.0, "unit_price": 200.0, "revenue": -400.0},
    {"date": "2026-11-30", "outlet": "Indiranagar", "city": "Bengaluru", "item": "Latte", "category": "Coffee", "qty": 12.0, "unit_price": 220.0, "revenue": 2640.0},
]


@pytest.fixture
def sample_sales_df() -> pd.DataFrame:
    """Return a fresh copy of deterministic sales rows covering 2 months and 3 outlets."""
    return pd.DataFrame(SAMPLE_ROWS)


@pytest.fixture
def empty_sales_df() -> pd.DataFrame:
    """Return an empty DataFrame with the cleaned CSV schema."""
    return pd.DataFrame(
        columns=["date", "outlet", "city", "item", "category", "qty", "unit_price", "revenue"]
    )


@pytest.fixture
def sample_sales_csv(tmp_path: Path, sample_sales_df: pd.DataFrame) -> Path:
    """Write the deterministic sample dataset into an isolated temporary CSV file."""
    csv_path = tmp_path / "sales_cleaned.csv"
    sample_sales_df.to_csv(csv_path, index=False)
    return csv_path


@pytest.fixture
def use_sample_data(monkeypatch: pytest.MonkeyPatch, sample_sales_csv: Path) -> Path:
    """Point data_loader and API routes at the temporary sample CSV."""
    monkeypatch.setattr(data_loader, "SALES_DATA_PATH", sample_sales_csv)
    monkeypatch.setattr(api_main, "load_sales_data", data_loader.load_sales_data)
    return sample_sales_csv


@pytest.fixture
def client() -> TestClient:
    """Return a FastAPI TestClient for the CaféIQ app."""
    return TestClient(api_main.app)
