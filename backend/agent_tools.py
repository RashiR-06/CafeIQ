"""Python tools available to the CaféIQ agent."""

from datetime import date


def _get_latest_dataset_date() -> date | None:
    """Return the latest valid sales date in the cleaned dataset, or None if empty."""
    import pandas as pd

    from backend.main import _load_sales_or_500

    all_sales = _load_sales_or_500()
    if all_sales.empty or "date" not in all_sales.columns:
        return None

    parsed_dates = pd.to_datetime(all_sales["date"], errors="coerce").dropna()
    if parsed_dates.empty:
        return None

    return parsed_dates.max().date()


def resolve_period(period: str, reference_date: date | None = None) -> tuple[date, date]:
    """Convert a named period into an inclusive ``(start_date, end_date)`` range.

    ``"last month"`` is anchored to the latest calendar month available in the
    sales dataset (or ``reference_date`` when provided) rather than the system
    clock, so relative queries remain accurate after the dataset's final date.
    """
    period = period.strip().lower()

    if period == "last month":
        anchor = reference_date if reference_date is not None else _get_latest_dataset_date()
        if anchor is None:
            raise ValueError(
                "Cannot resolve 'last month' because no sales dates are available."
            )

        start_date = anchor.replace(day=1)
        if anchor.month == 12:
            next_month = anchor.replace(year=anchor.year + 1, month=1, day=1)
        else:
            next_month = anchor.replace(month=anchor.month + 1, day=1)
        end_date = date.fromordinal(next_month.toordinal() - 1)

        return start_date, end_date

    raise ValueError(f"Unsupported period: {period}")


def get_outlet_revenue(outlet: str, period: str) -> dict:
    """Calculate revenue for a valid outlet during a specified period."""

    from fastapi import HTTPException
    import pandas as pd

    from backend.main import _get_filtered_sales_data, _load_sales_or_500

    outlet = outlet.strip()
    try:
        all_sales = _load_sales_or_500()
    except HTTPException as exc:
        return {"error": str(exc.detail) if exc.detail else "Sales dataset is unavailable."}

    valid_outlets = (
        all_sales["outlet"]
        .dropna()
        .astype(str)
        .str.strip()
        .unique()
    )

    if outlet.casefold() not in [name.casefold() for name in valid_outlets]:
        return {
            "error": f"Outlet '{outlet}' was not found in the sales dataset.",
            "available_outlets": sorted(valid_outlets),
        }

    parsed_dates = (
        pd.to_datetime(all_sales["date"], errors="coerce").dropna()
        if not all_sales.empty and "date" in all_sales.columns
        else pd.Series(dtype="datetime64[ns]")
    )
    latest_date = parsed_dates.max().date() if not parsed_dates.empty else None

    try:
        start_date, end_date = resolve_period(period, reference_date=latest_date)
    except ValueError as exc:
        return {
            "error": str(exc),
            "supported_periods": ["last month"],
        }

    try:
        filtered_df, _ = _get_filtered_sales_data(
            outlet=outlet,
            start_date=start_date,
            end_date=end_date,
        )
    except HTTPException as exc:
        return {"error": str(exc.detail) if exc.detail else "Sales dataset is unavailable."}

    return {
        "outlet": outlet,
        "period": period,
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "currency": "INR",
        "total_revenue": round(float(filtered_df["revenue"].sum()), 2),
        "total_records": int(len(filtered_df)),
    }


def _resolve_optional_period(
    period: str | None,
) -> tuple[date | None, date | None, str, dict | None]:
    """Resolve an optional named period, returning an error dict if unsupported."""
    from fastapi import HTTPException

    if period is None or not period.strip():
        return None, None, "all time", None

    cleaned_period = period.strip()
    try:
        start_date, end_date = resolve_period(cleaned_period)
    except HTTPException as exc:
        return (
            None,
            None,
            cleaned_period,
            {"error": str(exc.detail) if exc.detail else "Sales dataset is unavailable."},
        )
    except ValueError as exc:
        return (
            None,
            None,
            cleaned_period,
            {
                "error": str(exc),
                "supported_periods": ["last month"],
            },
        )

    return start_date, end_date, cleaned_period, None


def _validate_optional_outlet(outlet: str | None) -> tuple[str | None, dict | None]:
    """Trim and validate an optional outlet name against the sales dataset."""
    if outlet is None or not outlet.strip():
        return None, None

    from backend.main import _load_sales_or_500

    cleaned_outlet = outlet.strip()
    all_sales = _load_sales_or_500()
    valid_outlets = (
        all_sales["outlet"]
        .dropna()
        .astype(str)
        .str.strip()
        .unique()
    )

    if cleaned_outlet.casefold() not in [name.casefold() for name in valid_outlets]:
        return None, {
            "error": f"Outlet '{cleaned_outlet}' was not found in the sales dataset.",
            "available_outlets": sorted(valid_outlets),
        }

    return cleaned_outlet, None


def get_top_products(
    limit: int = 5,
    period: str | None = None,
    outlet: str | None = None,
    category: str | None = None,
) -> dict:
    """Return top-selling products ranked by total revenue (descending)."""
    from backend.main import filtered_sales_items

    if isinstance(limit, bool) or not isinstance(limit, int) or limit < 1:
        return {"error": "Limit must be a positive integer (1 or greater)."}

    start_date, end_date, period_label, period_error = _resolve_optional_period(period)
    if period_error is not None:
        return period_error

    cleaned_outlet, outlet_error = _validate_optional_outlet(outlet)
    if outlet_error is not None:
        return outlet_error

    cleaned_category = category.strip() if category and category.strip() else None

    result = filtered_sales_items(
        outlet=cleaned_outlet,
        category=cleaned_category,
        start_date=start_date,
        end_date=end_date,
    )
    all_items = result["items"]

    return {
        "currency": "INR",
        "period": period_label,
        "limit": limit,
        "filters_applied": result["filters_applied"],
        "total_matching_products": len(all_items),
        "products": all_items[:limit],
    }


def get_category_sales(
    period: str | None = None,
    outlet: str | None = None,
) -> dict:
    """Return revenue, units sold, and share grouped by menu category."""
    from backend.main import filtered_sales_categories

    start_date, end_date, period_label, period_error = _resolve_optional_period(period)
    if period_error is not None:
        return period_error

    cleaned_outlet, outlet_error = _validate_optional_outlet(outlet)
    if outlet_error is not None:
        return outlet_error

    result = filtered_sales_categories(
        outlet=cleaned_outlet,
        start_date=start_date,
        end_date=end_date,
    )

    return {
        "currency": "INR",
        "period": period_label,
        "filters_applied": result["filters_applied"],
        "categories": result["categories"],
    }


def compare_outlets(
    period: str | None = None,
    category: str | None = None,
) -> dict:
    """Compare revenue, units sold, and share across café outlets."""
    from backend.main import filtered_sales_outlets

    start_date, end_date, period_label, period_error = _resolve_optional_period(period)
    if period_error is not None:
        return period_error

    cleaned_category = category.strip() if category and category.strip() else None

    result = filtered_sales_outlets(
        category=cleaned_category,
        start_date=start_date,
        end_date=end_date,
    )
    outlets = result["outlets"]

    return {
        "currency": "INR",
        "period": period_label,
        "filters_applied": result["filters_applied"],
        "top_outlet": outlets[0]["outlet"] if outlets else None,
        "outlets": outlets,
    }


def get_sales_summary(
    period: str | None = None,
    outlet: str | None = None,
    category: str | None = None,
) -> dict:
    """Return overall revenue, units sold, record count, and date range."""
    import pandas as pd

    from backend.main import _get_filtered_sales_data

    start_date, end_date, period_label, period_error = _resolve_optional_period(period)
    if period_error is not None:
        return period_error

    cleaned_outlet, outlet_error = _validate_optional_outlet(outlet)
    if outlet_error is not None:
        return outlet_error

    cleaned_category = category.strip() if category and category.strip() else None

    filtered_df, filters_applied = _get_filtered_sales_data(
        outlet=cleaned_outlet,
        category=cleaned_category,
        start_date=start_date,
        end_date=end_date,
    )

    if filtered_df.empty:
        return {
            "currency": "INR",
            "period": period_label,
            "filters_applied": filters_applied,
            "total_records": 0,
            "total_revenue": 0.0,
            "units_sold": 0,
            "average_revenue_per_record": 0.0,
            "earliest_date": None,
            "latest_date": None,
        }

    raw_mean = filtered_df["revenue"].mean()
    raw_min_date = filtered_df["date"].min()
    raw_max_date = filtered_df["date"].max()

    return {
        "currency": "INR",
        "period": period_label,
        "filters_applied": filters_applied,
        "total_records": int(len(filtered_df)),
        "total_revenue": round(float(filtered_df["revenue"].sum()), 2),
        "units_sold": int(filtered_df["qty"].sum()),
        "average_revenue_per_record": round(float(raw_mean), 2) if pd.notna(raw_mean) else 0.0,
        "earliest_date": str(raw_min_date) if pd.notna(raw_min_date) else None,
        "latest_date": str(raw_max_date) if pd.notna(raw_max_date) else None,
    }