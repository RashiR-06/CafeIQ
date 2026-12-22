import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import ChartCard from '../ui/ChartCard'
import {
  formatCompactINR,
  formatINR,
  formatNumber,
  formatShortDate,
  formatShortMonth,
} from '../../utils/formatters'
import { CHART_COLORS } from './chartColors'

// Maps pre-aggregated /sales/trends records into chart points.
function mapTrendData(trends, period) {
  if (!Array.isArray(trends) || trends.length === 0) return []

  return trends
    .filter((entry) => entry && typeof entry.date === 'string')
    .map((entry) => ({
      date: entry.date,
      label: period === 'monthly' ? formatShortMonth(entry.date) : formatShortDate(entry.date),
      revenue: Number.isFinite(entry.total_revenue) ? entry.total_revenue : 0,
      qty: Number.isFinite(entry.units_sold) ? entry.units_sold : 0,
    }))
}

function RevenueTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0].payload

  return (
    <div className="chart-tooltip">
      <p className="chart-tooltip-label">
        {point.label} ({point.date})
      </p>
      <p className="chart-tooltip-value">{formatINR(point.revenue)}</p>
      <p className="chart-tooltip-meta">{formatNumber(point.qty)} units sold</p>
    </div>
  )
}

function RevenueTrendChart({ trends = [], period = 'monthly' }) {
  const data = mapTrendData(trends, period)

  return (
    <ChartCard
      title="Revenue Trend"
      subtitle={
        period === 'monthly'
          ? 'Monthly revenue totals over time'
          : 'Daily revenue totals over time'
      }
      tag="INR"
    >
      {data.length === 0 ? (
        <div className="chart-empty">No sales data available for revenue trend.</div>
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
            <defs>
              <linearGradient id="cafeRevenueFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={CHART_COLORS.coffee} stopOpacity={0.28} />
                <stop offset="95%" stopColor={CHART_COLORS.coffee} stopOpacity={0.02} />
              </linearGradient>
            </defs>

            <CartesianGrid stroke={CHART_COLORS.latte} strokeDasharray="3 3" vertical={false} />

            <XAxis
              dataKey="label"
              tick={{ fill: CHART_COLORS.textMuted, fontSize: 11.5 }}
              tickMargin={6}
              minTickGap={24}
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

            <Tooltip content={<RevenueTooltip />} />

            <Area
              type="monotone"
              dataKey="revenue"
              name="Revenue"
              stroke={CHART_COLORS.coffee}
              strokeWidth={2.5}
              fill="url(#cafeRevenueFill)"
              dot={{ r: 3, fill: CHART_COLORS.surface, stroke: CHART_COLORS.espresso, strokeWidth: 1.5 }}
              activeDot={{ r: 5.5, fill: CHART_COLORS.espresso, stroke: CHART_COLORS.surface, strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}

export default RevenueTrendChart
