import './ChartCard.css'

// Reusable card wrapper that gives every Recharts visualization consistent styling
// and a fixed-height body so ResponsiveContainer always knows how big to render.
function ChartCard({ title, subtitle, tag, children }) {
  return (
    <article className="chart-card">
      <div className="chart-card-header">
        <div>
          <h3 className="chart-card-title">{title}</h3>
          {subtitle && <p className="chart-card-subtitle">{subtitle}</p>}
        </div>
        {tag && <span className="chart-card-tag">{tag}</span>}
      </div>

      <div className="chart-card-body">{children}</div>
    </article>
  )
}

export default ChartCard
