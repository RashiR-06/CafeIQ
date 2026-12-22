"""Reusable loader for CaféIQ's cleaned sales dataset."""

from pathlib import Path

import pandas as pd

# Resolve the project root from this file's location, NOT the terminal's cwd:
#   __file__              -> <project_root>/backend/data_loader.py
#   .resolve()            -> absolute path (follows symlinks if any)
#   .parent               -> <project_root>/backend
#   .parent.parent        -> <project_root>
PROJECT_ROOT: Path = Path(__file__).resolve().parent.parent

# Full path to the already-cleaned CSV file.
SALES_DATA_PATH: Path = PROJECT_ROOT / "data" / "processed" / "sales_cleaned.csv"


def load_sales_data() -> pd.DataFrame:
    """Load the cleaned café sales CSV into a Pandas DataFrame.

    Raises:
        FileNotFoundError: If ``data/processed/sales_cleaned.csv`` does not exist.
    """
    if not SALES_DATA_PATH.exists():
        raise FileNotFoundError(
            f"Cleaned sales dataset not found at: {SALES_DATA_PATH}. "
            "Make sure data/processed/sales_cleaned.csv exists "
            "(you can generate it by running backend/clean_data.py from the project root)."
        )

    # Read the CSV as-is without modifying or re-cleaning its contents.
    return pd.read_csv(SALES_DATA_PATH)
