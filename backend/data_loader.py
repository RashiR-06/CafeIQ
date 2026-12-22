"""Reusable loader for CaféIQ's cleaned sales dataset."""

from pathlib import Path
from threading import Lock

import pandas as pd

# Resolve the project root from this file's location, NOT the terminal's cwd:
#   __file__              -> <project_root>/backend/data_loader.py
#   .resolve()            -> absolute path (follows symlinks if any)
#   .parent               -> <project_root>/backend
#   .parent.parent        -> <project_root>
PROJECT_ROOT: Path = Path(__file__).resolve().parent.parent

# Full path to the already-cleaned CSV file.
SALES_DATA_PATH: Path = PROJECT_ROOT / "data" / "processed" / "sales_cleaned.csv"

# Simple in-memory cache keyed by (path, mtime_ns, size) so parallel dashboard
# requests don't re-parse the CSV from disk repeatedly.
_CACHE_LOCK = Lock()
_cached_key: tuple[str, int, int] | None = None
_cached_df: pd.DataFrame | None = None


def clear_sales_data_cache() -> None:
    """Clear the cached sales DataFrame (useful for tests or manual reloads)."""
    global _cached_key, _cached_df
    with _CACHE_LOCK:
        _cached_key = None
        _cached_df = None


def load_sales_data() -> pd.DataFrame:
    """Load the cleaned café sales CSV into a Pandas DataFrame.

    Returns a copy of the cached DataFrame when the underlying file has not
    changed, preventing callers from mutating shared cache state.

    Raises:
        FileNotFoundError: If ``data/processed/sales_cleaned.csv`` does not exist.
    """
    global _cached_key, _cached_df

    if not SALES_DATA_PATH.exists():
        clear_sales_data_cache()
        raise FileNotFoundError(
            f"Cleaned sales dataset not found at: {SALES_DATA_PATH}. "
            "Make sure data/processed/sales_cleaned.csv exists "
            "(you can generate it by running backend/clean_data.py from the project root)."
        )

    stat = SALES_DATA_PATH.stat()
    cache_key = (str(SALES_DATA_PATH.resolve()), stat.st_mtime_ns, stat.st_size)

    with _CACHE_LOCK:
        if _cached_key == cache_key and _cached_df is not None:
            return _cached_df.copy()

        # Read the CSV as-is without modifying or re-cleaning its contents.
        df = pd.read_csv(SALES_DATA_PATH)
        _cached_key = cache_key
        _cached_df = df
        return df.copy()
