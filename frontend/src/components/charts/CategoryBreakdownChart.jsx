import { Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import ChartCard from '../ui/ChartCard'
import { formatINR, formatNumber } from '../../utils/formatters'
import { CATEGORY_COLORS, CHART_COLORS } from './chartColors'

// Maps pre-aggregated /sales/categories records and assigns warm slice colors directly
// on each data object (preferred in Recharts v3 instead of deprecated <Cell>).
function mapCategoryData(categories) {
  if (!Array.isArray(categories) || categories.length === 0) return []

  return categories
    .filter((entry) => entry && typeof entry.category === 'string')
    .map((entry, index) => ({
      name: entry.category,
      value: Number.isFinite(entry.total_revenue) ? entry.total_revenue : 0,
      share: Number.isFinite(entry.revenue_share) ? entry.revenue_share : 0,
      units: Number.isFinite(entry.units_sold) ? entry.units_sold : 0,
      fill: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
    }))
}

function CategoryTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null
  const slice = payload[0].payload

  return (
    <div className="chart-tooltip">
      <p className="chart-tooltip-label">{slice.name}</p>
      <p className="chart-tooltip-value">{formatINR(slice.value)}</p>
      <p className="chart-tooltip-meta">
        {slice.share.toFixed(1)}% share · {formatNumber(slice.units)} units
      </p>
    </div>
  )
}

function CategoryBreakdownChart({ categories = [] }) {
  const data = mapCategoryData(categories)

  return (
    <ChartCard
      title="Category Breakdown"
      subtitle="Revenue contribution by menu category"
      tag="Share"
    >
      {data.length === 0 ? (
        <div className="chart-empty">No sales data available for categories.</div>
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="44%"
              innerRadius="50%"
              outerRadius="74%"
              paddingAngle={2}
              stroke={CHART_COLORS.surface}
              strokeWidth={2}
            />
            <Tooltip content={<CategoryTooltip />} />
            <Legend
              verticalAlign="bottom"
              iconType="circle"
              iconSize={9}
              wrapperStyle={{ paddingTop: 8, fontSize: '0.8125rem' }}
              formatter={(value) => (
                <span style={{ color: CHART_COLORS.espresso, fontSize: '0.8125rem' }}>
                  {value}
                </span>
              )}
            />
          </PieChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}

export default CategoryBreakdownChart
