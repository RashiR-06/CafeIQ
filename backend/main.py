"""FastAPI entry point for the CaféIQ backend."""

from datetime import date
from typing import Literal

import pandas as pd
from fastapi import FastAPI, HTTPException

from backend.data_loader import load_sales_data

# Create the FastAPI application instance.
# Uvicorn looks for this `app` object when starting the server (backend.main:app).
app = FastAPI(
    title="CaféIQ API",
    description="Sales intelligence backend API for CaféIQ.",
)


# Route decorator: tells FastAPI to run this function for HTTP GET requests to "/".
@app.get("/")
def read_root():
    """Return a welcome message identifying the CaféIQ backend."""
    # Returning a Python dict automatically sends it as a JSON HTTP response.
    return {
        "app": "CaféIQ",
        "message": "Welcome to the CaféIQ Sales Intelligence API",
    }


# Health-check route: lets developers or monitoring tools verify the server is running.
@app.get("/health")
def health_check():
    """Return the current health status of the backend service."""
    return {
        "status": "healthy",
        "service": "CaféIQ API",
    }


# Shared loader helper: prevents repeating FileNotFoundError handling and avoids
# leaking the server's local filesystem path in HTTP error responses.
def _load_sales_or_500() -> pd.DataFrame:
    try:
        return load_sales_data()
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=500,
            detail="Sales dataset is unavailable.",
        ) from exc


# Sales summary route: calculates headline metrics from the cleaned CSV via Pandas.
@app.get("/sales/summary")
def sales_summary():
    """Return high-level summary statistics across all cleaned sales records."""
    df = _load_sales_or_500()

    # Guard against an empty CSV so we never divide by zero or return NaN.
    if df.empty:
        return {
            "total_records": 0,
            "total_revenue": 0.0,
            "total_units_sold": 0,
            "average_revenue_per_record": 0.0,
            "earliest_date": None,
            "latest_date": None,
            "outlets": [],
        }

    # Convert Pandas/NumPy scalars (e.g. numpy.int64, numpy.float64) to standard
    # Python types so FastAPI can serialize them to JSON reliably.
    total_records = int(len(df))
    total_revenue = round(float(df["revenue"].sum()), 2)
    total_units_sold = int(df["qty"].sum())
    raw_mean = df["revenue"].mean()
    average_revenue_per_record = round(float(raw_mean), 2) if pd.notna(raw_mean) else 0.0
    raw_min_date = df["date"].min()
    raw_max_date = df["date"].max()
    earliest_date = str(raw_min_date) if pd.notna(raw_min_date) else None
    latest_date = str(raw_max_date) if pd.notna(raw_max_date) else None
    outlets = sorted(str(outlet) for outlet in df["outlet"].dropna().unique().tolist())

    return {
        "total_records": total_records,
        "total_revenue": total_revenue,
        "total_units_sold": total_units_sold,
        "average_revenue_per_record": average_revenue_per_record,
        "earliest_date": earliest_date,
        "latest_date": latest_date,
        "outlets": outlets,
    }


# KPI analytics route: powers the four headline KPI cards on the CaféIQ dashboard.
@app.get("/sales/kpis")
def sales_kpis():
    """Return the four core KPI metrics calculated from the cleaned sales CSV."""
    df = _load_sales_or_500()

    # Guard against an empty dataset so division and groupby never fail.
    if df.empty:
        return {
            "total_revenue": 0.0,
            "units_sold": 0,
            "average_item_price": 0.0,
            "top_outlet": {
                "name": None,
                "revenue": 0.0,
            },
        }

    # Total revenue and units sold across all records.
    raw_total_revenue = float(df["revenue"].sum())
    total_revenue = round(raw_total_revenue, 2)
    units_sold = int(df["qty"].sum())

    # Weighted average price per unit sold (safe if total quantity is zero).
    average_item_price = (
        round(raw_total_revenue / units_sold, 2) if units_sold > 0 else 0.0
    )

    # Aggregate revenue by outlet and pick the highest-earning outlet.
    revenue_by_outlet = df.groupby("outlet")["revenue"].sum()
    if revenue_by_outlet.empty:
        top_outlet_name = None
        top_outlet_revenue = 0.0
    else:
        top_outlet_name = str(revenue_by_outlet.idxmax())
        top_outlet_revenue = round(float(revenue_by_outlet.max()), 2)

    return {
        "total_revenue": total_revenue,
        "units_sold": units_sold,
        "average_item_price": average_item_price,
        "top_outlet": {
            "name": top_outlet_name,
            "revenue": top_outlet_revenue,
        },
    }


# Item-wise analytics route: ranks menu items by total revenue.
@app.get("/sales/items")
def sales_items():
    """Return aggregated sales metrics grouped by item and category."""
    df = _load_sales_or_500()

    if df.empty:
        return {"items": []}

    # Group by both item and category, then sum quantity and revenue for each group.
    grouped = (
        df.groupby(["item", "category"], as_index=False)
        .agg(
            units_sold=("qty", "sum"),
            total_revenue=("revenue", "sum"),
        )
        .sort_values(by=["total_revenue", "units_sold"], ascending=[False, False])
    )

    items = []
    for _, row in grouped.iterrows():
        units_sold = int(row["units_sold"])
        raw_revenue = float(row["total_revenue"])
        avg_price = round(raw_revenue / units_sold, 2) if units_sold > 0 else 0.0

        items.append(
            {
                "item": str(row["item"]),
                "category": str(row["category"]),
                "units_sold": units_sold,
                "total_revenue": round(raw_revenue, 2),
                "average_selling_price": avg_price,
            }
        )

    return {"items": items}


# Category-wise analytics route: compares revenue and share across menu categories.
@app.get("/sales/categories")
def sales_categories():
    """Return aggregated sales metrics grouped by category."""
    df = _load_sales_or_500()

    if df.empty:
        return {"categories": []}

    overall_revenue = float(df["revenue"].sum())

    # Group by category, aggregate quantity and revenue, then sort highest revenue first.
    grouped = (
        df.groupby("category", as_index=False)
        .agg(
            units_sold=("qty", "sum"),
            total_revenue=("revenue", "sum"),
        )
        .sort_values(by=["total_revenue", "units_sold"], ascending=[False, False])
    )

    categories = []
    for _, row in grouped.iterrows():
        units_sold = int(row["units_sold"])
        raw_revenue = float(row["total_revenue"])
        revenue_share = (
            round((raw_revenue / overall_revenue) * 100, 2)
            if overall_revenue > 0
            else 0.0
        )
        avg_price = round(raw_revenue / units_sold, 2) if units_sold > 0 else 0.0

        categories.append(
            {
                "category": str(row["category"]),
                "units_sold": units_sold,
                "total_revenue": round(raw_revenue, 2),
                "revenue_share": revenue_share,
                "average_selling_price": avg_price,
            }
        )

    return {"categories": categories}


# Outlet-wise analytics route: compares performance across café locations.
@app.get("/sales/outlets")
def sales_outlets():
    """Return aggregated sales metrics grouped by outlet and city."""
    df = _load_sales_or_500()

    if df.empty:
        return {"outlets": []}

    overall_revenue = float(df["revenue"].sum())

    # Group by both outlet and city so each row keeps its location context.
    grouped = (
        df.groupby(["outlet", "city"], as_index=False)
        .agg(
            units_sold=("qty", "sum"),
            total_revenue=("revenue", "sum"),
        )
        .sort_values(by=["total_revenue", "units_sold"], ascending=[False, False])
    )

    outlets = []
    for _, row in grouped.iterrows():
        units_sold = int(row["units_sold"])
        raw_revenue = float(row["total_revenue"])
        revenue_share = (
            round((raw_revenue / overall_revenue) * 100, 2)
            if overall_revenue > 0
            else 0.0
        )
        avg_price = round(raw_revenue / units_sold, 2) if units_sold > 0 else 0.0

        outlets.append(
            {
                "outlet": str(row["outlet"]),
                "city": str(row["city"]),
                "units_sold": units_sold,
                "total_revenue": round(raw_revenue, 2),
                "revenue_share": revenue_share,
                "average_selling_price": avg_price,
            }
        )

    return {"outlets": outlets}


# Sales trends route: tracks revenue and units over time (monthly or daily).
@app.get("/sales/trends")
def sales_trends(period: Literal["monthly", "daily"] = "monthly"):
    """Return chronologically sorted sales trends grouped by month or day.

    FastAPI validates ``period`` automatically using ``Literal`` and returns
    HTTP 422 for unsupported values.
    """
    df = _load_sales_or_500()

    if df.empty:
        return {"period": period, "trends": []}

    # Safely convert the date column to datetime; unparseable values become NaT.
    parsed_dates = pd.to_datetime(df["date"], errors="coerce")
    valid_mask = parsed_dates.notna()
    if not valid_mask.any():
        return {"period": period, "trends": []}

    valid_df = df.loc[valid_mask].copy()
    valid_dates = parsed_dates.loc[valid_mask]

    # Format each row's date into a monthly ("YYYY-MM") or daily ("YYYY-MM-DD") bucket.
    date_format = "%Y-%m" if period == "monthly" else "%Y-%m-%d"
    valid_df["period_date"] = valid_dates.dt.strftime(date_format)

    # Sum quantity and revenue per bucket, then sort chronologically (oldest first).
    grouped = (
        valid_df.groupby("period_date", as_index=False)
        .agg(
            units_sold=("qty", "sum"),
            total_revenue=("revenue", "sum"),
        )
        .sort_values(by="period_date", ascending=True)
    )

    trends = [
        {
            "date": str(row["period_date"]),
            "units_sold": int(row["units_sold"]),
            "total_revenue": round(float(row["total_revenue"]), 2),
        }
        for _, row in grouped.iterrows()
    ]

    return {
        "period": period,
        "trends": trends,
    }


# Shared helper for filtered endpoints so validation and matching rules stay identical.
def _get_filtered_sales_data(
    outlet: str | None = None,
    city: str | None = None,
    category: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
) -> tuple[pd.DataFrame, dict[str, str]]:
    """Load sales data and apply optional case-insensitive and inclusive date filters."""
    # Validate date range before loading the CSV so invalid requests fail fast.
    if start_date is not None and end_date is not None and start_date > end_date:
        raise HTTPException(
            status_code=422,
            detail="start_date cannot be later than end_date.",
        )

    # Record only the filters supplied by the user (trimming surrounding whitespace).
    filters_applied: dict[str, str] = {}
    outlet_clean = outlet.strip() if outlet is not None else ""
    city_clean = city.strip() if city is not None else ""
    category_clean = category.strip() if category is not None else ""

    if outlet_clean:
        filters_applied["outlet"] = outlet_clean
    if city_clean:
        filters_applied["city"] = city_clean
    if category_clean:
        filters_applied["category"] = category_clean
    if start_date is not None:
        filters_applied["start_date"] = start_date.isoformat()
    if end_date is not None:
        filters_applied["end_date"] = end_date.isoformat()

    df = _load_sales_or_500()

    # Work on a copy so the original DataFrame is never modified.
    filtered_df = df.copy()

    # Exact text matching, ignoring case and leading/trailing whitespace.
    for column, value in (
        ("outlet", outlet_clean),
        ("city", city_clean),
        ("category", category_clean),
    ):
        if value and not filtered_df.empty:
            mask = (
                filtered_df[column].astype("string").str.strip().str.casefold()
                == value.casefold()
            ).fillna(False)
            filtered_df = filtered_df.loc[mask]

    # Inclusive date-range filtering (includes both start_date and end_date).
    if (start_date is not None or end_date is not None) and not filtered_df.empty:
        parsed_dates = pd.to_datetime(filtered_df["date"], errors="coerce")
        if start_date is not None:
            filtered_df = filtered_df.loc[parsed_dates >= pd.Timestamp(start_date)]
            parsed_dates = parsed_dates.loc[filtered_df.index]
        if end_date is not None:
            filtered_df = filtered_df.loc[parsed_dates <= pd.Timestamp(end_date)]

    return filtered_df, filters_applied


# Filtered sales summary route: lets clients combine optional filters via query params.
@app.get("/sales/filtered-summary")
def filtered_sales_summary(
    outlet: str | None = None,
    city: str | None = None,
    category: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
):
    """Return summary totals after applying any user-supplied optional filters."""
    filtered_df, filters_applied = _get_filtered_sales_data(
        outlet=outlet,
        city=city,
        category=category,
        start_date=start_date,
        end_date=end_date,
    )

    if filtered_df.empty:
        return {
            "filters_applied": filters_applied,
            "total_records": 0,
            "total_revenue": 0.0,
            "total_units_sold": 0,
            "average_revenue_per_record": 0.0,
        }

    raw_mean = filtered_df["revenue"].mean()
    average_revenue_per_record = round(float(raw_mean), 2) if pd.notna(raw_mean) else 0.0

    return {
        "filters_applied": filters_applied,
        "total_records": int(len(filtered_df)),
        "total_revenue": round(float(filtered_df["revenue"].sum()), 2),
        "total_units_sold": int(filtered_df["qty"].sum()),
        "average_revenue_per_record": average_revenue_per_record,
    }


# Filtered item analytics route: ranks menu items within the filtered dataset.
@app.get("/sales/filtered-items")
def filtered_sales_items(
    outlet: str | None = None,
    city: str | None = None,
    category: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
):
    """Return item-wise sales metrics calculated over the filtered dataset."""
    filtered_df, filters_applied = _get_filtered_sales_data(
        outlet=outlet,
        city=city,
        category=category,
        start_date=start_date,
        end_date=end_date,
    )

    if filtered_df.empty:
        return {
            "filters_applied": filters_applied,
            "items": [],
        }

    # Share is calculated against the filtered subset's total revenue.
    filtered_total_revenue = float(filtered_df["revenue"].sum())

    grouped = (
        filtered_df.groupby(["item", "category"], as_index=False)
        .agg(
            units_sold=("qty", "sum"),
            total_revenue=("revenue", "sum"),
        )
        .sort_values(by=["total_revenue", "units_sold"], ascending=[False, False])
    )

    items = []
    for _, row in grouped.iterrows():
        units_sold = int(row["units_sold"])
        raw_revenue = float(row["total_revenue"])
        revenue_share = (
            round((raw_revenue / filtered_total_revenue) * 100, 2)
            if filtered_total_revenue > 0
            else 0.0
        )
        avg_price = round(raw_revenue / units_sold, 2) if units_sold > 0 else 0.0

        items.append(
            {
                "item": str(row["item"]),
                "category": str(row["category"]),
                "units_sold": units_sold,
                "total_revenue": round(raw_revenue, 2),
                "revenue_share": revenue_share,
                "average_selling_price": avg_price,
            }
        )

    return {
        "filters_applied": filters_applied,
        "items": items,
    }


# Filtered outlet analytics route: compares outlets within the filtered dataset.
@app.get("/sales/filtered-outlets")
def filtered_sales_outlets(
    outlet: str | None = None,
    city: str | None = None,
    category: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
):
    """Return outlet-wise sales metrics calculated over the filtered dataset."""
    filtered_df, filters_applied = _get_filtered_sales_data(
        outlet=outlet,
        city=city,
        category=category,
        start_date=start_date,
        end_date=end_date,
    )

    if filtered_df.empty:
        return {
            "filters_applied": filters_applied,
            "outlets": [],
        }

    # Share is calculated against the filtered subset's total revenue.
    filtered_total_revenue = float(filtered_df["revenue"].sum())

    grouped = (
        filtered_df.groupby(["outlet", "city"], as_index=False)
        .agg(
            units_sold=("qty", "sum"),
            total_revenue=("revenue", "sum"),
        )
        .sort_values(by=["total_revenue", "units_sold"], ascending=[False, False])
    )

    outlets = []
    for _, row in grouped.iterrows():
        units_sold = int(row["units_sold"])
        raw_revenue = float(row["total_revenue"])
        revenue_share = (
            round((raw_revenue / filtered_total_revenue) * 100, 2)
            if filtered_total_revenue > 0
            else 0.0
        )
        avg_price = round(raw_revenue / units_sold, 2) if units_sold > 0 else 0.0

        outlets.append(
            {
                "outlet": str(row["outlet"]),
                "city": str(row["city"]),
                "units_sold": units_sold,
                "total_revenue": round(raw_revenue, 2),
                "revenue_share": revenue_share,
                "average_selling_price": avg_price,
            }
        )

    return {
        "filters_applied": filters_applied,
        "outlets": outlets,
    }


# Filtered category analytics route: compares categories within the filtered dataset.
@app.get("/sales/filtered-categories")
def filtered_sales_categories(
    outlet: str | None = None,
    city: str | None = None,
    category: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
):
    """Return category-wise sales metrics calculated over the filtered dataset."""
    filtered_df, filters_applied = _get_filtered_sales_data(
        outlet=outlet,
        city=city,
        category=category,
        start_date=start_date,
        end_date=end_date,
    )

    if filtered_df.empty:
        return {
            "filters_applied": filters_applied,
            "categories": [],
        }

    # Share is calculated against the filtered subset's total revenue.
    filtered_total_revenue = float(filtered_df["revenue"].sum())

    grouped = (
        filtered_df.groupby("category", as_index=False)
        .agg(
            units_sold=("qty", "sum"),
            total_revenue=("revenue", "sum"),
        )
        .sort_values(by=["total_revenue", "units_sold"], ascending=[False, False])
    )

    categories = []
    for _, row in grouped.iterrows():
        units_sold = int(row["units_sold"])
        raw_revenue = float(row["total_revenue"])
        revenue_share = (
            round((raw_revenue / filtered_total_revenue) * 100, 2)
            if filtered_total_revenue > 0
            else 0.0
        )
        avg_price = round(raw_revenue / units_sold, 2) if units_sold > 0 else 0.0

        categories.append(
            {
                "category": str(row["category"]),
                "units_sold": units_sold,
                "total_revenue": round(raw_revenue, 2),
                "revenue_share": revenue_share,
                "average_selling_price": avg_price,
            }
        )

    return {
        "filters_applied": filters_applied,
        "categories": categories,
    }
