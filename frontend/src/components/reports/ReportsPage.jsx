import {
  buildCategoriesCsv,
  buildCombinedReportCsv,
  buildOutletsCsv,
  buildProductsCsv,
  buildReportFilename,
  buildSummaryCsv,
  buildTrendsCsv,
  downloadCsv,
} from '../../utils/csvExport'
import {
  formatINR,
  formatNumber,
  formatShortDate,
  formatShortMonth,
} from '../../utils/formatters'
import { DATE_RANGE_OPTIONS } from '../../utils/dateFilters'
import { buildReportInsights } from '../../utils/reportInsights'
import './ReportsPage.css'

function formatPeriodLabel(dateValue, period) {
  if (!dateValue) return '—'
  return period === 'monthly' ? formatShortMonth(dateValue) : formatShortDate(dateValue)
}

function formatShare(value) {
  return Number.isFinite(value) ? `${value.toFixed(1)}%` : '—'
}

function ReportsPage({
  summary = null,
  categories = [],
  outlets = [],
  items = [],
  trends = [],
  trendPeriod = 'monthly',
  dateRange = 'all',
  onDateRangeChange,
  selectedOutlet = 'all',
  onOutletChange,
  availableOutlets = [],
  dateBoundsReady = false,
  onResetFilters,
  outletLabel = 'All Outlets',
  dateRangeLabel = 'All Time',
  exportFilters = {},
  loading = false,
  errors = [],
  onRetry,
}) {
  const safeCategories = Array.isArray(categories) ? categories : []
  const safeOutlets = Array.isArray(outlets) ? outlets : []
  const safeItems = Array.isArray(items) ? items : []
  const safeTrends = Array.isArray(trends) ? trends : []
  const safeErrors = Array.isArray(errors) ? errors : []

  const insights = buildReportInsights({
    summary,
    categories: safeCategories,
    outlets: safeOutlets,
    items: safeItems,
    trends: safeTrends,
    trendPeriod,
  })

  const hasSummaryData = insights.summary.total_records > 0
  const hasCategories = safeCategories.length > 0
  const hasOutlets = safeOutlets.length > 0
  const hasItems = safeItems.length > 0
  const hasTrends = safeTrends.length > 0
  const hasAnyData = hasSummaryData || hasCategories || hasOutlets || hasItems || hasTrends
  const allFailed = !loading && safeErrors.length > 0 && !hasAnyData

  const avgSellingPrice =
    insights.summary.total_units_sold > 0
      ? insights.summary.total_revenue / insights.summary.total_units_sold
      : null

  function handleExportFullReport() {
    if (!hasAnyData) return
    const csv = buildCombinedReportCsv({
      summary,
      categories: safeCategories,
      outlets: safeOutlets,
      items: safeItems,
      trends: safeTrends,
      trendPeriod,
      outletLabel,
      dateRangeLabel,
    })
    downloadCsv(csv, buildReportFilename('full-report', exportFilters))
  }

  function handleExportSummary() {
    if (!hasSummaryData) return
    const csv = buildSummaryCsv(summary, { outletLabel, dateRangeLabel })
    downloadCsv(csv, buildReportFilename('summary', exportFilters))
  }

  function handleExportCategories() {
    if (!hasCategories) return
    downloadCsv(buildCategoriesCsv(safeCategories), buildReportFilename('categories', exportFilters))
  }

  function handleExportOutlets() {
    if (!hasOutlets) return
    downloadCsv(buildOutletsCsv(safeOutlets), buildReportFilename('outlets', exportFilters))
  }

  function handleExportProducts() {
    if (!hasItems) return
    downloadCsv(buildProductsCsv(safeItems), buildReportFilename('products', exportFilters))
  }

  function handleExportTrends() {
    if (!hasTrends) return
    downloadCsv(
      buildTrendsCsv(safeTrends, trendPeriod),
      buildReportFilename(`trends-${trendPeriod}`, exportFilters)
    )
  }

  const trend = insights.trend_insights
  const outletComp = insights.outlet_comparison
  const products = insights.product_leaders

  const changePrefix = trend.change_amount > 0 ? '+' : ''
  const pctPrefix = trend.change_percent > 0 ? '+' : ''

  return (
    <div className="reports-page">
      {/* 1. Report header */}
      <header className="reports-header">
        <div className="reports-heading">
          <h1 className="reports-title">Reports &amp; Insights</h1>
          <p className="reports-subtitle">
            Structured performance summary, evidence-based comparisons, and CSV exports.
          </p>
          <div className="reports-meta" aria-label="Active report scope">
            <span className="reports-meta-pill">{dateRangeLabel}</span>
            <span className="reports-meta-pill">{outletLabel}</span>
            <span className="reports-meta-pill">Currency: INR</span>
          </div>
        </div>

        <button
          type="button"
          className="reports-export-primary"
          onClick={handleExportFullReport}
          disabled={loading || !hasAnyData}
        >
          Export Full Report CSV
        </button>
      </header>

      <main className="reports-content">
        {/* Shared filter bar (reuses App.jsx filter state and handlers) */}
        <section className="reports-filters-bar" aria-label="Report filters">
          <div className="reports-filters-controls">
            <div className="reports-filter-group">
              <label className="reports-filter-label" htmlFor="reports-date-range-filter">
                Date range
              </label>
              <select
                id="reports-date-range-filter"
                className="reports-filter-select"
                value={dateRange}
                onChange={(event) => onDateRangeChange?.(event.target.value)}
                disabled={!dateBoundsReady && dateRange === 'all'}
              >
                {DATE_RANGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="reports-filter-group">
              <label className="reports-filter-label" htmlFor="reports-outlet-filter">
                Outlet
              </label>
              <select
                id="reports-outlet-filter"
                className="reports-filter-select"
                value={selectedOutlet}
                onChange={(event) => onOutletChange?.(event.target.value)}
                disabled={availableOutlets.length === 0 && selectedOutlet === 'all'}
              >
                <option value="all">All Outlets</option>
                {availableOutlets.map((outlet) => (
                  <option key={outlet} value={outlet}>
                    {outlet}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(dateRange !== 'all' || selectedOutlet !== 'all') && onResetFilters && (
            <button
              type="button"
              className="reports-filter-reset"
              onClick={onResetFilters}
            >
              Reset filters
            </button>
          )}
        </section>

        {/* Loading state */}
        {loading && (
          <section className="reports-status" role="status" aria-live="polite">
            <span className="reports-spinner" aria-hidden="true" />
            <div>
              <h2 className="reports-status-title">Preparing report…</h2>
              <p className="reports-status-text">
                Loading analytics for {dateRangeLabel} · {outletLabel}.
              </p>
            </div>
          </section>
        )}

        {/* Error state (partial or full) */}
        {!loading && safeErrors.length > 0 && (
          <section className="reports-status reports-status--error" role="alert">
            <div className="reports-status-body">
              <h2 className="reports-status-title">
                {allFailed
                  ? 'Unable to load report data'
                  : 'Some report sections could not be loaded'}
              </h2>
              <p className="reports-status-text">
                {allFailed
                  ? safeErrors[0]?.message || 'Please check the backend server and retry.'
                  : `Failed sections: ${safeErrors.map((err) => err.label).join(', ')}.`}
              </p>
            </div>
            {onRetry && (
              <button type="button" className="reports-retry-btn" onClick={onRetry}>
                Retry
              </button>
            )}
          </section>
        )}

        {/* Empty state */}
        {!loading && !allFailed && !hasAnyData && (
          <section className="reports-empty-state">
            <h2 className="reports-section-title">No data available for this report</h2>
            <p className="reports-muted">
              Try selecting a wider date range or switching back to All Outlets.
            </p>
          </section>
        )}

        {/* Main report body */}
        {!loading && !allFailed && hasAnyData && (
          <>
            {/* 2. Sales summary */}
            <section className="reports-section" aria-labelledby="report-summary-title">
              <div className="reports-section-header">
                <div>
                  <h2 id="report-summary-title" className="reports-section-title">
                    Sales Summary
                  </h2>
                  <p className="reports-section-subtitle">
                    Aggregate figures for the currently selected report scope.
                  </p>
                </div>
                <button
                  type="button"
                  className="reports-export-btn"
                  onClick={handleExportSummary}
                  disabled={!hasSummaryData}
                >
                  Export Summary CSV
                </button>
              </div>

              <div className="reports-summary-grid">
                <article className="reports-metric-card">
                  <span className="reports-metric-label">Total Revenue</span>
                  <p className="reports-metric-value">
                    {hasSummaryData ? formatINR(insights.summary.total_revenue) : '—'}
                  </p>
                  <span className="reports-metric-meta">INR</span>
                </article>
                <article className="reports-metric-card">
                  <span className="reports-metric-label">Units Sold</span>
                  <p className="reports-metric-value">
                    {hasSummaryData ? formatNumber(insights.summary.total_units_sold) : '—'}
                  </p>
                  <span className="reports-metric-meta">Total quantity</span>
                </article>
                <article className="reports-metric-card">
                  <span className="reports-metric-label">Sales Records</span>
                  <p className="reports-metric-value">
                    {hasSummaryData ? formatNumber(insights.summary.total_records) : '—'}
                  </p>
                  <span className="reports-metric-meta">Dataset rows</span>
                </article>
                <article className="reports-metric-card">
                  <span className="reports-metric-label">Avg Revenue / Record</span>
                  <p className="reports-metric-value">
                    {hasSummaryData
                      ? formatINR(insights.summary.average_revenue_per_record)
                      : '—'}
                  </p>
                  <span className="reports-metric-meta">Per row</span>
                </article>
                <article className="reports-metric-card">
                  <span className="reports-metric-label">Avg Selling Price</span>
                  <p className="reports-metric-value">
                    {avgSellingPrice !== null ? formatINR(avgSellingPrice) : '—'}
                  </p>
                  <span className="reports-metric-meta">Weighted by units</span>
                </article>
              </div>
            </section>

            {/* 3. Business insights */}
            <section className="reports-section" aria-labelledby="report-insights-title">
              <div className="reports-section-header">
                <div>
                  <h2 id="report-insights-title" className="reports-section-title">
                    Business Insights
                  </h2>
                  <p className="reports-section-subtitle">
                    Data-derived comparisons calculated directly from the active dataset.
                  </p>
                </div>
                <span className="reports-badge">Rule-Based</span>
              </div>

              <div className="reports-insights-grid">
                <article className="reports-insight-card">
                  <span className="reports-insight-label">Top Category</span>
                  <p className="reports-insight-primary">
                    {insights.top_category ? insights.top_category.category : '—'}
                  </p>
                  <p className="reports-insight-detail">
                    {insights.top_category
                      ? `${formatINR(insights.top_category.total_revenue)} (${formatShare(insights.top_category.revenue_share)} of revenue · ${formatNumber(insights.top_category.units_sold)} units)`
                      : 'No category records available.'}
                  </p>
                </article>

                <article className="reports-insight-card">
                  <span className="reports-insight-label">Highest Revenue Outlet</span>
                  <p className="reports-insight-primary">
                    {outletComp.highest ? outletComp.highest.outlet : '—'}
                  </p>
                  <p className="reports-insight-detail">
                    {outletComp.highest
                      ? `${outletComp.highest.city ? `${outletComp.highest.city} · ` : ''}${formatINR(outletComp.highest.total_revenue)} (${formatShare(outletComp.highest.revenue_share)} share)`
                      : 'No outlet records available.'}
                  </p>
                </article>

                <article className="reports-insight-card">
                  <span className="reports-insight-label">Lowest Revenue Outlet</span>
                  <p className="reports-insight-primary">
                    {outletComp.lowest ? outletComp.lowest.outlet : '—'}
                  </p>
                  <p className="reports-insight-detail">
                    {outletComp.lowest
                      ? `${outletComp.lowest.city ? `${outletComp.lowest.city} · ` : ''}${formatINR(outletComp.lowest.total_revenue)} (${formatShare(outletComp.lowest.revenue_share)} share)`
                      : outletComp.outlet_count === 1
                        ? 'Only one outlet is in the current filter.'
                        : 'No outlet records available.'}
                  </p>
                </article>

                <article className="reports-insight-card">
                  <span className="reports-insight-label">Outlet Revenue Gap</span>
                  <p className="reports-insight-primary">
                    {outletComp.revenue_gap !== null ? formatINR(outletComp.revenue_gap) : '—'}
                  </p>
                  <p className="reports-insight-detail">
                    {outletComp.revenue_gap !== null
                      ? `Between ${outletComp.highest.outlet} and ${outletComp.lowest.outlet}${outletComp.revenue_ratio !== null ? ` (${outletComp.revenue_ratio.toFixed(2)}×)` : ''}`
                      : 'Select 2 or more outlets to compare revenue spread.'}
                  </p>
                </article>

                <article className="reports-insight-card">
                  <span className="reports-insight-label">Highest-Revenue Product</span>
                  <p className="reports-insight-primary">
                    {products.highest_revenue ? products.highest_revenue.item : '—'}
                  </p>
                  <p className="reports-insight-detail">
                    {products.highest_revenue
                      ? `${formatINR(products.highest_revenue.total_revenue)} across ${formatNumber(products.highest_revenue.units_sold)} units`
                      : 'No product records available.'}
                  </p>
                </article>

                <article className="reports-insight-card">
                  <span className="reports-insight-label">Highest-Volume Product</span>
                  <p className="reports-insight-primary">
                    {products.highest_volume ? products.highest_volume.item : '—'}
                  </p>
                  <p className="reports-insight-detail">
                    {products.highest_volume
                      ? `${formatNumber(products.highest_volume.units_sold)} units sold (${formatINR(products.highest_volume.total_revenue)} revenue)`
                      : 'No product records available.'}
                  </p>
                </article>

                <article className="reports-insight-card">
                  <span className="reports-insight-label">Average Selling Price Leader</span>
                  <p className="reports-insight-primary">
                    {products.highest_avg_price ? products.highest_avg_price.item : '—'}
                  </p>
                  <p className="reports-insight-detail">
                    {products.highest_avg_price
                      ? `${formatINR(products.highest_avg_price.average_selling_price)} avg price (${products.highest_avg_price.category})`
                      : 'No eligible product price data.'}
                  </p>
                </article>
              </div>
            </section>

            {/* 4. Trend highlights */}
            <section className="reports-section" aria-labelledby="report-trends-title">
              <div className="reports-section-header">
                <div>
                  <h2 id="report-trends-title" className="reports-section-title">
                    Trend Highlights
                  </h2>
                  <p className="reports-section-subtitle">
                    {trend.period_count > 0
                      ? `Based on ${trend.period_count} ${trendPeriod === 'daily' ? 'daily' : 'monthly'} period${trend.period_count === 1 ? '' : 's'}.`
                      : 'No trend records available.'}
                  </p>
                </div>
                <button
                  type="button"
                  className="reports-export-btn"
                  onClick={handleExportTrends}
                  disabled={!hasTrends}
                >
                  Export Trends CSV
                </button>
              </div>

              {hasTrends ? (
                <div className="reports-summary-grid">
                  <article className="reports-metric-card">
                    <span className="reports-metric-label">First → Last Change</span>
                    <p
                      className={`reports-metric-value ${
                        trend.direction === 'up'
                          ? 'reports-metric-value--up'
                          : trend.direction === 'down'
                            ? 'reports-metric-value--down'
                            : ''
                      }`}
                    >
                      {trend.change_amount !== null
                        ? `${changePrefix}${formatINR(trend.change_amount)}`
                        : '—'}
                    </p>
                    <span className="reports-metric-meta">
                      {trend.first_period && trend.last_period && trend.period_count >= 2
                        ? `${formatPeriodLabel(trend.first_period.date, trendPeriod)} to ${formatPeriodLabel(trend.last_period.date, trendPeriod)}`
                        : 'Needs 2+ periods'}
                    </span>
                  </article>

                  <article className="reports-metric-card">
                    <span className="reports-metric-label">Percentage Change</span>
                    <p
                      className={`reports-metric-value ${
                        trend.direction === 'up'
                          ? 'reports-metric-value--up'
                          : trend.direction === 'down'
                            ? 'reports-metric-value--down'
                            : ''
                      }`}
                    >
                      {trend.change_percent !== null
                        ? `${pctPrefix}${trend.change_percent.toFixed(2)}%`
                        : '—'}
                    </p>
                    <span className="reports-metric-meta">
                      {trend.direction ? `Direction: ${trend.direction}` : 'Not applicable'}
                    </span>
                  </article>

                  <article className="reports-metric-card">
                    <span className="reports-metric-label">Peak Revenue Period</span>
                    <p className="reports-metric-value">
                      {trend.peak_period
                        ? formatPeriodLabel(trend.peak_period.date, trendPeriod)
                        : '—'}
                    </p>
                    <span className="reports-metric-meta">
                      {trend.peak_period ? formatINR(trend.peak_period.total_revenue) : '—'}
                    </span>
                  </article>

                  <article className="reports-metric-card">
                    <span className="reports-metric-label">Lowest Revenue Period</span>
                    <p className="reports-metric-value">
                      {trend.lowest_period
                        ? formatPeriodLabel(trend.lowest_period.date, trendPeriod)
                        : '—'}
                    </p>
                    <span className="reports-metric-meta">
                      {trend.lowest_period ? formatINR(trend.lowest_period.total_revenue) : '—'}
                    </span>
                  </article>

                  <article className="reports-metric-card">
                    <span className="reports-metric-label">
                      Avg Revenue / {trendPeriod === 'daily' ? 'Day' : 'Month'}
                    </span>
                    <p className="reports-metric-value">
                      {trend.average_revenue_per_period !== null
                        ? formatINR(trend.average_revenue_per_period)
                        : '—'}
                    </p>
                    <span className="reports-metric-meta">Across {trend.period_count} periods</span>
                  </article>
                </div>
              ) : (
                <div className="reports-table-empty">No trend data available.</div>
              )}
            </section>

            {/* 5. Performance tables */}
            <section className="reports-section" aria-labelledby="report-categories-title">
              <div className="reports-table-card">
                <div className="reports-section-header">
                  <div>
                    <h2 id="report-categories-title" className="reports-section-title">
                      Category Performance
                    </h2>
                    <p className="reports-section-subtitle">
                      Ranked by total revenue in INR.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="reports-export-btn"
                    onClick={handleExportCategories}
                    disabled={!hasCategories}
                  >
                    Export Categories CSV
                  </button>
                </div>

                {hasCategories ? (
                  <div className="reports-table-wrap">
                    <table className="reports-table">
                      <thead>
                        <tr>
                          <th scope="col">Category</th>
                          <th scope="col" className="align-right">Units Sold</th>
                          <th scope="col" className="align-right">Revenue</th>
                          <th scope="col" className="align-right">Share</th>
                          <th scope="col" className="align-right">Avg Price</th>
                        </tr>
                      </thead>
                      <tbody>
                        {safeCategories.map((row) => (
                          <tr key={row.category}>
                            <td className="reports-cell-strong">{row.category}</td>
                            <td className="align-right numeric-cell">{formatNumber(row.units_sold)}</td>
                            <td className="align-right numeric-cell reports-cell-strong">
                              {formatINR(row.total_revenue)}
                            </td>
                            <td className="align-right numeric-cell">{formatShare(row.revenue_share)}</td>
                            <td className="align-right numeric-cell">
                              {formatINR(row.average_selling_price)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="reports-table-empty">No category records available.</div>
                )}
              </div>
            </section>

            <section className="reports-section" aria-labelledby="report-outlets-title">
              <div className="reports-table-card">
                <div className="reports-section-header">
                  <div>
                    <h2 id="report-outlets-title" className="reports-section-title">
                      Outlet Performance
                    </h2>
                    <p className="reports-section-subtitle">
                      Comparison of revenue, volume, share, and average selling price.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="reports-export-btn"
                    onClick={handleExportOutlets}
                    disabled={!hasOutlets}
                  >
                    Export Outlets CSV
                  </button>
                </div>

                {hasOutlets ? (
                  <div className="reports-table-wrap">
                    <table className="reports-table">
                      <thead>
                        <tr>
                          <th scope="col">Outlet</th>
                          <th scope="col">City</th>
                          <th scope="col" className="align-right">Units Sold</th>
                          <th scope="col" className="align-right">Revenue</th>
                          <th scope="col" className="align-right">Share</th>
                          <th scope="col" className="align-right">Avg Price</th>
                        </tr>
                      </thead>
                      <tbody>
                        {safeOutlets.map((row) => (
                          <tr key={`${row.outlet}-${row.city}`}>
                            <td className="reports-cell-strong">{row.outlet}</td>
                            <td>{row.city || '—'}</td>
                            <td className="align-right numeric-cell">{formatNumber(row.units_sold)}</td>
                            <td className="align-right numeric-cell reports-cell-strong">
                              {formatINR(row.total_revenue)}
                            </td>
                            <td className="align-right numeric-cell">{formatShare(row.revenue_share)}</td>
                            <td className="align-right numeric-cell">
                              {formatINR(row.average_selling_price)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="reports-table-empty">No outlet records available.</div>
                )}
              </div>
            </section>

            <section className="reports-section" aria-labelledby="report-products-title">
              <div className="reports-table-card">
                <div className="reports-section-header">
                  <div>
                    <h2 id="report-products-title" className="reports-section-title">
                      Top Products
                    </h2>
                    <p className="reports-section-subtitle">
                      Menu items ranked by revenue with volume, share, and average price.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="reports-export-btn"
                    onClick={handleExportProducts}
                    disabled={!hasItems}
                  >
                    Export Products CSV
                  </button>
                </div>

                {hasItems ? (
                  <div className="reports-table-wrap">
                    <table className="reports-table">
                      <thead>
                        <tr>
                          <th scope="col">Item</th>
                          <th scope="col">Category</th>
                          <th scope="col" className="align-right">Units Sold</th>
                          <th scope="col" className="align-right">Revenue</th>
                          <th scope="col" className="align-right">Share</th>
                          <th scope="col" className="align-right">Avg Price</th>
                        </tr>
                      </thead>
                      <tbody>
                        {safeItems.map((row, index) => (
                          <tr key={`${row.item}-${row.category ?? index}`}>
                            <td>
                              <div className="reports-item-name">
                                <span className="reports-rank" aria-hidden="true">
                                  {index + 1}
                                </span>
                                <span className="reports-cell-strong">{row.item}</span>
                              </div>
                            </td>
                            <td>
                              <span className="reports-category-pill">{row.category || '—'}</span>
                            </td>
                            <td className="align-right numeric-cell">{formatNumber(row.units_sold)}</td>
                            <td className="align-right numeric-cell reports-cell-strong">
                              {formatINR(row.total_revenue)}
                            </td>
                            <td className="align-right numeric-cell">{formatShare(row.revenue_share)}</td>
                            <td className="align-right numeric-cell">
                              {formatINR(row.average_selling_price)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="reports-table-empty">No product records available.</div>
                )}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  )
}

export default ReportsPage
