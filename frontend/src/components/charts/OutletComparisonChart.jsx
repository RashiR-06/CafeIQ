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

// Maps pre-aggregated /sales/outlets records, highlighting the leading outlet in Espresso.
function mapOutletData(outlets) {
  if (!Array.isArray(outlets) || outlets.length === 0) return []

  return outlets
    .filter((entry) => entry && typeof entry.outlet === 'string')
    .map((entry, index) => ({
      outlet: entry.outlet,
      city: entry.city || '',
      revenue: Number.isFinite(entry.total_revenue) ? entry.total_revenue : 0,
      qty: Number.isFinite(entry.units_sold) ? entry.units_sold : 0,
      share: Number.isFinite(entry.revenue_share) ? entry.revenue_share : null,
      fill: index === 0 ? CHART_COLORS.espresso : CHART_COLORS.mocha,
    }))
}

function OutletTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null
  const outlet = payload[0].payload

  return (
    <div className="chart-tooltip">
      <p className="chart-tooltip-label">
        {outlet.city ? `${outlet.outlet} — ${outlet.city}` : outlet.outlet}
      </p>
      <p className="chart-tooltip-value">{formatINR(outlet.revenue)}</p>
      <p className="chart-tooltip-meta">
        {formatNumber(outlet.qty)} units sold
        {outlet.share !== null ? ` · ${outlet.share.toFixed(1)}% share` : ''}
      </p>
    </div>
  )
}

function OutletComparisonChart({ outlets = [] }) {
  const data = mapOutletData(outlets)

  return (
    <ChartCard
      title="Outlet Comparison"
      subtitle="Revenue comparison across café outlets (top outlet highlighted)"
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
              width={60}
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
