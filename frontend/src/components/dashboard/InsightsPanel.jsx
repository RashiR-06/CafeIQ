import { formatINR, formatNumber } from '../../utils/formatters'
import './InsightsPanel.css'

// Helper to pick the entry with the highest revenue from a grouped object map.
function findTopEntry(groupedMap) {
  const entries = Object.values(groupedMap)
  if (entries.length === 0) return null
  return entries.sort((a, b) => b.revenue - a.revenue)[0]
}

// Derives 3 short, factual summary insights directly from salesRows.
// No AI/LLM calls happen here — Gemini integration will be added in a later phase.
function buildSampleInsights(salesRows) {
  if (!Array.isArray(salesRows) || salesRows.length === 0) return []

  let totalRevenue = 0
  const byCategory = {}
  const byOutlet = {}
  const byItem = {}

  for (const row of salesRows) {
    totalRevenue += row.revenue

    if (!byCategory[row.category]) {
      byCategory[row.category] = { name: row.category, revenue: 0 }
    }
    byCategory[row.category].revenue += row.revenue

    if (!byOutlet[row.outlet]) {
      byOutlet[row.outlet] = { name: row.outlet, city: row.city, revenue: 0 }
    }
    byOutlet[row.outlet].revenue += row.revenue

    if (!byItem[row.item]) {
      byItem[row.item] = { name: row.item, category: row.category, revenue: 0, qty: 0 }
    }
    byItem[row.item].revenue += row.revenue
    byItem[row.item].qty += row.qty
  }

  const topCategory = findTopEntry(byCategory)
  const topOutlet = findTopEntry(byOutlet)
  const topItem = findTopEntry(byItem)

  const insights = []

  if (topCategory && totalRevenue > 0) {
    const share = ((topCategory.revenue / totalRevenue) * 100).toFixed(1)
    insights.push({
      id: 'top-category',
      label: 'Top Category',
      text: `${topCategory.name} accounts for ${share}% of revenue (${formatINR(topCategory.revenue)}).`,
    })
  }

  if (topOutlet && totalRevenue > 0) {
    const share = ((topOutlet.revenue / totalRevenue) * 100).toFixed(1)
    insights.push({
      id: 'leading-outlet',
      label: 'Leading Outlet',
      text: `${topOutlet.name} (${topOutlet.city}) leads at ${formatINR(topOutlet.revenue)}, or ${share}% of total.`,
    })
  }

  if (topItem) {
    insights.push({
      id: 'top-item',
      label: 'Top-Selling Item',
      text: `${topItem.name} (${topItem.category}) generated ${formatINR(topItem.revenue)} from ${formatNumber(topItem.qty)} units sold.`,
    })
  }

  return insights
}

function InsightsPanel({ salesRows = [], isMockData = false }) {
  const insights = buildSampleInsights(salesRows)

  return (
    <article className="insights-panel" aria-labelledby="insights-panel-title">
      <div className="insights-header">
        <div>
          <h3 id="insights-panel-title" className="insights-title">
            {isMockData ? 'Sample Insights' : 'Sales Insights'}
          </h3>
          <p className="insights-subtitle">
            {isMockData
              ? 'Rule-based takeaways calculated from mock data'
              : 'Summary takeaways calculated from current sales data'}
          </p>
        </div>
        <span className="insights-badge">
          {isMockData ? 'Illustrative Insights' : 'Preview'}
        </span>
      </div>

      {insights.length === 0 ? (
        <div className="insights-empty">
          No sales data available yet to calculate sample insights.
        </div>
      ) : (
        <ul className="insights-list">
          {insights.map((insight) => (
            <li key={insight.id} className="insights-item">
              <span className="insights-item-label">{insight.label}</span>
              <p className="insights-item-text">{insight.text}</p>
            </li>
          ))}
        </ul>
      )}

      <p className="insights-footnote">
        Computed locally in JavaScript from the current rows — no AI model is connected yet.
        Gemini-powered insights will be added in a later milestone.
      </p>
    </article>
  )
}

export default InsightsPanel
