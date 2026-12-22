import { Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import ChartCard from '../ui/ChartCard'
import { formatINR } from '../../utils/formatters'
import { CATEGORY_COLORS, CHART_COLORS } from './chartColors'

// Aggregates revenue by menu category and assigns each slice a warm theme color
// directly on the data object (preferred in Recharts v3 instead of deprecated <Cell>).
function buildCategoryData(salesRows) {
  if (!Array.isArray(salesRows) || salesRows.length === 0) return []
  const byCategory = {}
  let totalRevenue = 0

  for (const row of salesRows) {
    byCategory[row.category] = (byCategory[row.category] || 0) + row.revenue
    totalRevenue += row.revenue
  }

  return Object.entries(byCategory)
    .map(([name, revenue]) => ({
      name,
      value: revenue,
      share: totalRevenue > 0 ? (revenue / totalRevenue) * 100 : 0,
    }))
    .sort((a, b) => b.value - a.value)
    .map((entry, index) => ({
      ...entry,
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
      <p className="chart-tooltip-meta">{slice.share.toFixed(1)}% of total revenue</p>
    </div>
  )
}

function CategoryBreakdownChart({ salesRows = [], isMockData = false }) {
  const data = buildCategoryData(salesRows)

  return (
    <ChartCard
      title="Category Breakdown"
      subtitle={
        isMockData
          ? 'Revenue share by menu category (sample rows)'
          : 'Revenue contribution by menu category'
      }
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
