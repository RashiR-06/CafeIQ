import KpiCard from '../ui/KpiCard'
import { formatINR, formatNumber } from '../../utils/formatters'
import './KpiGrid.css'

// Derives the four KPI summary values from sales rows matching the CSV schema.
function calculateKpiMetrics(salesRows) {
  if (!Array.isArray(salesRows) || salesRows.length === 0) {
    return {
      isEmpty: true,
      rowCount: 0,
      totalRevenue: 0,
      unitsSold: 0,
      avgItemPrice: 0,
      topOutletName: '—',
      topOutletRevenue: 0,
      outletCount: 0,
    }
  }

  let totalRevenue = 0
  let unitsSold = 0
  const revenueByOutlet = {}

  for (const row of salesRows) {
    totalRevenue += row.revenue
    unitsSold += row.qty
    revenueByOutlet[row.outlet] = (revenueByOutlet[row.outlet] || 0) + row.revenue
  }

  // Weighted average price per unit sold (more accurate than averaging unit_price alone)
  const avgItemPrice = unitsSold > 0 ? totalRevenue / unitsSold : 0

  let topOutletName = '—'
  let topOutletRevenue = 0

  for (const [outlet, revenue] of Object.entries(revenueByOutlet)) {
    if (revenue > topOutletRevenue) {
      topOutletName = outlet
      topOutletRevenue = revenue
    }
  }

  return {
    isEmpty: false,
    rowCount: salesRows.length,
    totalRevenue,
    unitsSold,
    avgItemPrice,
    topOutletName,
    topOutletRevenue,
    outletCount: Object.keys(revenueByOutlet).length,
  }
}

function KpiGrid({ salesRows = [], isMockData = false }) {
  const metrics = calculateKpiMetrics(salesRows)

  // Build an array of KPI card configs and render them with .map()
  const kpiItems = [
    {
      id: 'total-revenue',
      label: 'Total Revenue',
      tag: 'INR',
      value: metrics.isEmpty ? '—' : formatINR(metrics.totalRevenue),
      subtitle: metrics.isEmpty
        ? 'No sales data'
        : isMockData
          ? `Across ${metrics.outletCount} sample outlets`
          : `Across ${metrics.outletCount} outlets`,
    },
    {
      id: 'units-sold',
      label: 'Units Sold',
      value: metrics.isEmpty ? '—' : formatNumber(metrics.unitsSold),
      subtitle: metrics.isEmpty
        ? 'No sales data'
        : isMockData
          ? `From ${metrics.rowCount} sample sales rows`
          : `From ${metrics.rowCount} sales rows`,
    },
    {
      id: 'avg-item-price',
      label: 'Average Item Price',
      tag: 'INR',
      value: metrics.isEmpty ? '—' : formatINR(metrics.avgItemPrice),
      subtitle: metrics.isEmpty ? 'No sales data' : 'Weighted by quantity sold',
    },
    {
      id: 'top-outlet',
      label: 'Top Outlet',
      value: metrics.topOutletName,
      subtitle:
        metrics.topOutletRevenue > 0
          ? `${formatINR(metrics.topOutletRevenue)}${isMockData ? ' sample' : ''} revenue`
          : 'No outlet data',
    },
  ]

  return (
    <section className="kpi-section" aria-labelledby="kpi-section-title">
      <div className="kpi-section-header">
        <h2 id="kpi-section-title" className="kpi-section-title">
          Key Metrics
        </h2>
        {isMockData && (
          <span className="kpi-mock-badge">Illustrative Mock Data</span>
        )}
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
