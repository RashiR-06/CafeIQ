import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import ChartCard from '../ui/ChartCard'
import { formatCompactINR, formatINR, formatNumber } from '../../utils/formatters'
import { CHART_COLORS } from './chartColors'

// Aggregates revenue and units by outlet, sorted highest-to-lowest.
// Highlighting the leading outlet with Espresso fill makes comparison effortless.
function buildOutletData(salesRows) {
  if (!Array.isArray(salesRows) || salesRows.length === 0) return []
  const byOutlet = {}

  for (const row of salesRows) {
    if (!byOutlet[row.outlet]) {
      byOutlet[row.outlet] = { outlet: row.outlet, city: row.city, revenue: 0, qty: 0 }
    }
    byOutlet[row.outlet].revenue += row.revenue
    byOutlet[row.outlet].qty += row.qty
  }

  return Object.values(byOutlet)
    .sort((a, b) => b.revenue - a.revenue)
    .map((entry, index) => ({
      ...entry,
      fill: index === 0 ? CHART_COLORS.espresso : CHART_COLORS.mocha,
    }))
}

function OutletTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null
  const outlet = payload[0].payload

  return (
    <div className="chart-tooltip">
      <p className="chart-tooltip-label">
        {outlet.outlet} — {outlet.city}
      </p>
      <p className="chart-tooltip-value">{formatINR(outlet.revenue)}</p>
      <p className="chart-tooltip-meta">{formatNumber(outlet.qty)} units sold</p>
    </div>
  )
}

function OutletComparisonChart({ salesRows = [], isMockData = false }) {
  const data = buildOutletData(salesRows)

  return (
    <ChartCard
      title="Outlet Comparison"
      subtitle={
        isMockData
          ? 'Revenue by café outlet (sample rows; top outlet highlighted)'
          : 'Revenue comparison across café outlets'
      }
      tag="INR"
    >
      {data.length === 0 ? (
        <div className="chart-empty">No sales data available for outlets.</div>
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
            <CartesianGrid stroke={CHART_COLORS.latte} strokeDasharray="3 3" vertical={false} />

            <XAxis
              dataKey="outlet"
              tick={{ fill: CHART_COLORS.textMuted, fontSize: 11.5 }}
              tickMargin={6}
              interval={0}
              axisLine={{ stroke: CHART_COLORS.latte }}
              tickLine={false}
            />

            <YAxis
              tickFormatter={formatCompactINR}
              tick={{ fill: CHART_COLORS.textMuted, fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={58}
            />

            <Tooltip
              content={<OutletTooltip />}
              cursor={{ fill: CHART_COLORS.bg, opacity: 0.7 }}
            />

            <Bar dataKey="revenue" name="Revenue" radius={[8, 8, 0, 0]} maxBarSize={72} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}

export default OutletComparisonChart
