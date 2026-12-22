"""Python tools available to the CaféIQ agent."""

from datetime import date


def resolve_period(period: str) -> tuple[date, date]:
    """Convert a named period into an actual date range."""

    today = date.today()
    period = period.strip().lower()

    if period == "last month":
        first_day = today.replace(day=1)

        last_day_of_previous_month = first_day.fromordinal(
            first_day.toordinal() - 1
        )

        start_date = last_day_of_previous_month.replace(day=1)
        end_date = last_day_of_previous_month

        return start_date, end_date

    raise ValueError(f"Unsupported period: {period}")


def get_outlet_revenue(outlet: str, period: str) -> dict:
    """Calculate revenue for a valid outlet during a specified period."""

    from backend.main import _get_filtered_sales_data, _load_sales_or_500

    outlet = outlet.strip()
    all_sales = _load_sales_or_500()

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

    start_date, end_date = resolve_period(period)

    filtered_df, _ = _get_filtered_sales_data(
        outlet=outlet,
        start_date=start_date,
        end_date=end_date,
    )

    return {
        "outlet": outlet,
        "period": period,
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "currency": "INR",
        "total_revenue": round(float(filtered_df["revenue"].sum()), 2),
        "total_records": int(len(filtered_df)),
    }