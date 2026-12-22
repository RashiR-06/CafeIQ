"""Unit tests for data loading and data cleaning rules."""

import runpy
from pathlib import Path

import pandas as pd
import pytest

from backend import data_loader


def test_data_path_resolves_independent_of_cwd(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    """SALES_DATA_PATH must stay anchored to project root even when cwd changes."""
    expected = data_loader.PROJECT_ROOT / "data" / "processed" / "sales_cleaned.csv"
    monkeypatch.chdir(tmp_path)
    assert data_loader.SALES_DATA_PATH == expected
    assert data_loader.SALES_DATA_PATH.is_absolute()


def test_load_sales_data_reads_temp_csv(monkeypatch: pytest.MonkeyPatch, sample_sales_csv: Path):
    monkeypatch.setattr(data_loader, "SALES_DATA_PATH", sample_sales_csv)
    df = data_loader.load_sales_data()
    assert len(df) == 8
    assert list(df.columns) == [
        "date",
        "outlet",
        "city",
        "item",
        "category",
        "qty",
        "unit_price",
        "revenue",
    ]


def test_load_sales_data_missing_file_raises_helpful_error(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    missing = tmp_path / "does_not_exist.csv"
    monkeypatch.setattr(data_loader, "SALES_DATA_PATH", missing)
    with pytest.raises(FileNotFoundError) as exc_info:
        data_loader.load_sales_data()
    assert str(missing) in str(exc_info.value)


def test_load_sales_data_empty_csv(monkeypatch: pytest.MonkeyPatch, tmp_path: Path, empty_sales_df: pd.DataFrame):
    csv_path = tmp_path / "empty.csv"
    empty_sales_df.to_csv(csv_path, index=False)
    monkeypatch.setattr(data_loader, "SALES_DATA_PATH", csv_path)
    df = data_loader.load_sales_data()
    assert df.empty
    assert list(df.columns) == list(empty_sales_df.columns)


def test_clean_data_pipeline_handles_duplicates_dates_cities_backfill_and_refunds(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    """Run backend/clean_data.py against an isolated temporary data/ directory."""
    data_dir = tmp_path / "data"
    data_dir.mkdir()

    raw_csv = data_dir / "sales_2026-11.csv"
    raw_csv.write_text(
        "\n".join(
            [
                "date,outlet,city,item,category,qty,unit_price,revenue",
                # ISO date + missing revenue backfill
                "2026-11-01,Bandra,  bombay ,Cappuccino,Coffee,2,200,",
                # Exact duplicate of above row (should be dropped)
                "2026-11-01,Bandra,  bombay ,Cappuccino,Coffee,2,200,",
                # Slash date + city variant
                "05/11/2026,Indiranagar,Bangalore,Latte,Coffee,3,220,660",
                # Text date + city variant + refund preserved
                "10 Nov 2026,Koregaon Park,puna,Croissant,Bakery,-1,150,-150",
                # Completely empty row (should be dropped)
                ",,,,,,,",
            ]
        ),
        encoding="utf-8",
    )

    clean_script = data_loader.PROJECT_ROOT / "backend" / "clean_data.py"
    monkeypatch.chdir(tmp_path)
    runpy.run_path(str(clean_script))

    cleaned_path = data_dir / "processed" / "sales_cleaned.csv"
    assert cleaned_path.exists()

    cleaned = pd.read_csv(cleaned_path)
    assert len(cleaned) == 3
    assert cleaned["date"].tolist() == ["2026-11-01", "2026-11-05", "2026-11-10"]
    assert cleaned["city"].tolist() == ["Mumbai", "Bengaluru", "Pune"]
    # Revenue backfill: 2 * 200 = 400
    assert cleaned["revenue"].tolist() == [400.0, 660.0, -150.0]
    # Negative refund row preserved intact
    assert (cleaned["qty"] < 0).sum() == 1
    assert (cleaned["revenue"] < 0).sum() == 1


def test_clean_data_marks_unparseable_date_as_missing(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    (data_dir / "sales_2026-11.csv").write_text(
        "date,outlet,city,item,category,qty,unit_price,revenue\n"
        "not-a-date,Bandra,Mumbai,Latte,Coffee,1,200,200\n",
        encoding="utf-8",
    )

    clean_script = data_loader.PROJECT_ROOT / "backend" / "clean_data.py"
    monkeypatch.chdir(tmp_path)
    runpy.run_path(str(clean_script))

    cleaned = pd.read_csv(data_dir / "processed" / "sales_cleaned.csv")
    assert len(cleaned) == 1
    assert pd.isna(cleaned.loc[0, "date"])


def test_load_sales_data_cache_returns_copy_and_invalidates_on_change(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    data_loader.clear_sales_data_cache()
    csv_path = tmp_path / "cached.csv"
    csv_path.write_text(
        "date,outlet,city,item,category,qty,unit_price,revenue\n"
        "2026-11-01,Bandra,Mumbai,Latte,Coffee,2,200,400\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(data_loader, "SALES_DATA_PATH", csv_path)

    df1 = data_loader.load_sales_data()
    df1.loc[0, "revenue"] = 999999.0  # Mutating caller copy must not corrupt cache
    df2 = data_loader.load_sales_data()
    assert df2.loc[0, "revenue"] == 400.0

    # Updating file contents invalidates cache automatically
    csv_path.write_text(
        "date,outlet,city,item,category,qty,unit_price,revenue\n"
        "2026-11-01,Bandra,Mumbai,Latte,Coffee,5,200,1000\n"
        "2026-11-02,Baner,Pune,Chai,Tea,3,90,270\n",
        encoding="utf-8",
    )
    df3 = data_loader.load_sales_data()
    assert len(df3) == 2
    assert df3.loc[0, "revenue"] == 1000.0
