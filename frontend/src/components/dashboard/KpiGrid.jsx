import KpiCard from '../ui/KpiCard'
import { formatINR, formatNumber } from '../../utils/formatters'
import './KpiGrid.css'

// Displays headline KPI cards from pre-aggregated API responses.
function KpiGrid({ kpis = null, summary = null, outletCount = null, dateRangeLabel = null }) {
  const hasKpis = kpis !== null && typeof kpis === 'object'
  const totalRecords = Number.isFinite(summary?.total_records) ? summary.total_records : null
  const resolvedOutletCount = Number.isFinite(outletCount)
    ? outletCount
    : Array.isArray(summary?.outlets)
      ? summary.outlets.length
      : null
  const hasSalesData =
    hasKpis &&
    (totalRecords === null
      ? (kpis.units_sold ?? 0) > 0 || (kpis.total_revenue ?? 0) > 0
      : totalRecords > 0)

  const topOutletName = hasKpis && kpis.top_outlet?.name ? kpis.top_outlet.name : '—'
  const topOutletRevenue =
    hasKpis && Number.isFinite(kpis.top_outlet?.revenue) ? kpis.top_outlet.revenue : null

  const resolvedDateRange =
    dateRangeLabel ||
    (summary?.earliest_date && summary?.latest_date
      ? `${summary.earliest_date} to ${summary.latest_date}`
      : null)

  const kpiItems = [
    {
      id: 'total-revenue',
      label: 'Total Revenue',
      tag: 'INR',
      value: hasSalesData ? formatINR(kpis.total_revenue) : '—',
      subtitle: !hasSalesData
        ? 'No sales data'
        : resolvedOutletCount !== null
          ? `Across ${resolvedOutletCount} outlet${resolvedOutletCount === 1 ? '' : 's'}`
          : 'Total recorded revenue',
    },
    {
      id: 'units-sold',
      label: 'Units Sold',
      value: hasSalesData ? formatNumber(kpis.units_sold) : '—',
      subtitle: !hasSalesData
        ? 'No sales data'
        : totalRecords !== null
          ? `From ${formatNumber(totalRecords)} sales records`
          : 'Total quantity sold',
    },
    {
      id: 'avg-item-price',
      label: 'Average Item Price',
      tag: 'INR',
      value: hasSalesData ? formatINR(kpis.average_item_price) : '—',
      subtitle: hasSalesData ? 'Weighted by quantity sold' : 'No sales data',
    },
    {
      id: 'top-outlet',
      label: 'Top Outlet',
      value: topOutletName,
      subtitle:
        topOutletName !== '—' && topOutletRevenue !== null
          ? `${formatINR(topOutletRevenue)} revenue`
          : 'No outlet data',
    },
  ]

  return (
    <section className="kpi-section" aria-labelledby="kpi-section-title">
      <div className="kpi-section-header">
        <h2 id="kpi-section-title" className="kpi-section-title">
          Key Metrics
        </h2>
        {resolvedDateRange && <span className="kpi-mock-badge">{resolvedDateRange}</span>}
      </div>

      <div className="kpi-grid">
        {kpiItems.map((item) => (
          <KpiCard
            key={item.id}
            label={item.label}
            value={item.value}
            subtitle={item.subtitle}
            tag={item.tag}
          />
        ))}
      </div>
    </section>
  )
}

export default KpiGrid
