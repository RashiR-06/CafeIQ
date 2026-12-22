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
import { formatCompactINR, formatINR, formatNumber, formatShortDate } from '../../utils/formatters'
import { CHART_COLORS } from './chartColors'

// Groups sales rows by date and sorts chronologically so the trend line moves left-to-right.
function buildRevenueTrendData(salesRows) {
  if (!Array.isArray(salesRows) || salesRows.length === 0) return []
  const byDate = {}

  for (const row of salesRows) {
    if (!byDate[row.date]) {
      byDate[row.date] = { date: row.date, revenue: 0, qty: 0 }
    }
    byDate[row.date].revenue += row.revenue
    byDate[row.date].qty += row.qty
  }

  return Object.values(byDate)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => ({
      ...entry,
      label: formatShortDate(entry.date),
    }))
}

function RevenueTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0].payload

  return (
    <div className="chart-tooltip">
      <p className="chart-tooltip-label">{point.label} ({point.date})</p>
      <p className="chart-tooltip-value">{formatINR(point.revenue)}</p>
      <p className="chart-tooltip-meta">{formatNumber(point.qty)} units sold</p>
    </div>
  )
}

function RevenueTrendChart({ salesRows = [], isMockData = false }) {
  const data = buildRevenueTrendData(salesRows)

  return (
    <ChartCard
      title="Revenue Trend"
      subtitle={
        isMockData
          ? 'Daily revenue totals across illustrative sample dates'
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
              tick={{ fill: CHART_COLORS.textMuted, fontSize: 12 }}
              tickMargin={6}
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

            <Tooltip content={<RevenueTooltip />} />

            <Area
              type="monotone"
              dataKey="revenue"
              name="Revenue"
              stroke={CHART_COLORS.coffee}
              strokeWidth={2.5}
              fill="url(#cafeRevenueFill)"
              dot={{ r: 4, fill: CHART_COLORS.surface, stroke: CHART_COLORS.espresso, strokeWidth: 2 }}
              activeDot={{ r: 6, fill: CHART_COLORS.espresso, stroke: CHART_COLORS.surface, strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}

export default RevenueTrendChart
