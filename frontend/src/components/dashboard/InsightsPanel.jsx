import { formatINR, formatNumber } from '../../utils/formatters'
import './InsightsPanel.css'

// Builds up to 3 concise, rule-based takeaways directly from pre-aggregated API responses.
// This panel does NOT call Gemini or any AI model.
function buildRuleBasedInsights(categories, outlets, items) {
  const insights = []

  const topCategory = Array.isArray(categories) && categories.length > 0 ? categories[0] : null
  if (topCategory && typeof topCategory.category === 'string') {
    const shareText = Number.isFinite(topCategory.revenue_share)
      ? `${topCategory.revenue_share.toFixed(1)}% of revenue`
      : 'the leading category'
    insights.push({
      id: 'top-category',
      label: 'Top Category',
      text: `${topCategory.category} accounts for ${shareText} (${formatINR(topCategory.total_revenue)}).`,
    })
  }

  const topOutlet = Array.isArray(outlets) && outlets.length > 0 ? outlets[0] : null
  if (topOutlet && typeof topOutlet.outlet === 'string') {
    const location = topOutlet.city ? `${topOutlet.outlet} (${topOutlet.city})` : topOutlet.outlet
    const shareText = Number.isFinite(topOutlet.revenue_share)
      ? `, or ${topOutlet.revenue_share.toFixed(1)}% of total`
      : ''
    insights.push({
      id: 'leading-outlet',
      label: 'Leading Outlet',
      text: `${location} leads at ${formatINR(topOutlet.total_revenue)}${shareText}.`,
    })
  }

  const topItem = Array.isArray(items) && items.length > 0 ? items[0] : null
  if (topItem && typeof topItem.item === 'string') {
    const categoryText = topItem.category ? ` (${topItem.category})` : ''
    insights.push({
      id: 'top-item',
      label: 'Top-Selling Item',
      text: `${topItem.item}${categoryText} generated ${formatINR(topItem.total_revenue)} from ${formatNumber(topItem.units_sold)} units sold.`,
    })
  }

  return insights
}

function InsightsPanel({ categories = [], outlets = [], items = [] }) {
  const insights = buildRuleBasedInsights(categories, outlets, items)

  return (
    <article className="insights-panel" aria-labelledby="insights-panel-title">
      <div className="insights-header">
        <div>
          <h3 id="insights-panel-title" className="insights-title">
            Sales Insights
          </h3>
          <p className="insights-subtitle">
            Rule-based takeaways calculated from live sales data
          </p>
        </div>
        <span className="insights-badge">Rule-Based</span>
      </div>

      {insights.length === 0 ? (
        <div className="insights-empty">
          No sales data available yet to calculate insights.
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
        Calculated locally using simple rules from backend sales totals — not AI-generated.
      </p>
    </article>
  )
}

export default InsightsPanel
