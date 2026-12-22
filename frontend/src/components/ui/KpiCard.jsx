import './KpiCard.css'

// Reusable card for displaying a single key performance indicator.
// All content comes in through props so the same component works for any metric.
function KpiCard({ label, value, subtitle, tag }) {
  return (
    <article className="kpi-card">
      <div className="kpi-card-header">
        <span className="kpi-card-label">{label}</span>
        {tag && <span className="kpi-card-tag">{tag}</span>}
      </div>

      <p className="kpi-card-value">{value}</p>

      {subtitle && <p className="kpi-card-subtitle">{subtitle}</p>}
    </article>
  )
}

export default KpiCard
