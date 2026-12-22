import { useEffect, useMemo, useRef, useState } from 'react'
import OutletComparisonChart from '../charts/OutletComparisonChart'
import RevenueTrendChart from '../charts/RevenueTrendChart'
import CategoryBreakdownChart from '../charts/CategoryBreakdownChart'
import TopItemsTable from '../dashboard/TopItemsTable'
import {
  getFilteredSalesCategories,
  getFilteredSalesItems,
  getFilteredSalesOutlets,
  getFilteredSalesTrends,
} from '../../services/api'
import { DATE_RANGE_OPTIONS } from '../../utils/dateFilters'
import { formatINR, formatNumber } from '../../utils/formatters'
import { findOutletExtremes } from '../../utils/reportInsights'
import './OutletsPage.css'

const INITIAL_OUTLETS_STATE = {
  key: null,
  outlets: [],
  error: null,
}

const INITIAL_DRILL_STATE = {
  key: null,
  trends: [],
  trendPeriod: 'monthly',
  categories: [],
  items: [],
  errors: [],
}

function toFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function formatShare(value) {
  const numeric = toFiniteNumber(value)
  return numeric !== null ? `${numeric.toFixed(1)}%` : '—'
}

// Safely sorts outlet rows by revenue descending, then units sold descending.
function sortOutletsByRevenue(outlets) {
  if (!Array.isArray(outlets)) return []
  return [...outlets]
    .filter((entry) => entry && typeof entry.outlet === 'string')
    .sort((a, b) => {
      const revDiff = (toFiniteNumber(b.total_revenue) ?? 0) - (toFiniteNumber(a.total_revenue) ?? 0)
      if (revDiff !== 0) return revDiff
      return (toFiniteNumber(b.units_sold) ?? 0) - (toFiniteNumber(a.units_sold) ?? 0)
    })
}

function formatSignedValue(value, formatter) {
  const numeric = toFiniteNumber(value)
  if (numeric === null) return '—'
  const prefix = numeric > 0 ? '+' : numeric < 0 ? '−' : ''
  return `${prefix}${formatter(Math.abs(numeric))}`
}

function formatSignedPercent(value, decimals = 1) {
  const numeric = toFiniteNumber(value)
  if (numeric === null) return '—'
  const prefix = numeric > 0 ? '+' : numeric < 0 ? '−' : ''
  return `${prefix}${Math.abs(numeric).toFixed(decimals)}%`
}

function formatSignedPoints(value) {
  const numeric = toFiniteNumber(value)
  if (numeric === null) return '—'
  const prefix = numeric > 0 ? '+' : numeric < 0 ? '−' : ''
  return `${prefix}${Math.abs(numeric).toFixed(1)} pp`
}

// Computes safe proportional bar width (0..100%) relative to the leading value.
function computeBarPercent(value, maxValue) {
  const numeric = toFiniteNumber(value) ?? 0
  if (numeric <= 0 || maxValue <= 0) return 0
  return Math.min(100, Math.max(4, (numeric / maxValue) * 100))
}

// Computes opposing split-bar percentages for head-to-head comparison.
function computeDuelSplit(valueA, valueB) {
  const a = Math.max(0, toFiniteNumber(valueA) ?? 0)
  const b = Math.max(0, toFiniteNumber(valueB) ?? 0)
  const total = a + b
  if (total <= 0) return { pctA: 50, pctB: 50 }
  return {
    pctA: (a / total) * 100,
    pctB: (b / total) * 100,
  }
}

// Builds comparison rows strictly from dataset-supported outlet metrics.
function buildComparisonRows(outletA, outletB) {
  if (!outletA || !outletB) return []

  const metrics = [
    {
      key: 'total_revenue',
      label: 'Total Revenue',
      valueA: toFiniteNumber(outletA.total_revenue),
      valueB: toFiniteNumber(outletB.total_revenue),
      format: (v) => (v !== null ? formatINR(v) : '—'),
      formatDiff: (d) => formatSignedValue(d, formatINR),
    },
    {
      key: 'units_sold',
      label: 'Units Sold',
      valueA: toFiniteNumber(outletA.units_sold),
      valueB: toFiniteNumber(outletB.units_sold),
      format: (v) => (v !== null ? formatNumber(v) : '—'),
      formatDiff: (d) => formatSignedValue(d, formatNumber),
    },
    {
      key: 'revenue_share',
      label: 'Revenue Share',
      valueA: toFiniteNumber(outletA.revenue_share),
      valueB: toFiniteNumber(outletB.revenue_share),
      format: (v) => formatShare(v),
      formatDiff: (d) => formatSignedPoints(d),
    },
    {
      key: 'average_selling_price',
      label: 'Avg Selling Price',
      valueA: toFiniteNumber(outletA.average_selling_price),
      valueB: toFiniteNumber(outletB.average_selling_price),
      format: (v) => (v !== null ? formatINR(v) : '—'),
      formatDiff: (d) => formatSignedValue(d, formatINR),
    },
  ]

  return metrics.map((metric) => {
    const canDiff = metric.valueA !== null && metric.valueB !== null
    const diff = canDiff ? metric.valueA - metric.valueB : null
    const pctDiff = canDiff && metric.valueB > 0 ? (diff / metric.valueB) * 100 : null
    const direction = diff === null ? 'neutral' : diff > 0 ? 'up' : diff < 0 ? 'down' : 'neutral'
    const split = computeDuelSplit(metric.valueA, metric.valueB)

    return {
      ...metric,
      displayA: metric.format(metric.valueA),
      displayB: metric.format(metric.valueB),
      displayDiff: metric.formatDiff(diff),
      displayPct: formatSignedPercent(pctDiff),
      direction,
      winner: diff === null || diff === 0 ? 'tie' : diff > 0 ? 'a' : 'b',
      split,
    }
  })
}

function OutletsPage({
  dateRange = 'all',
  onDateRangeChange,
  selectedOutlet = 'all',
  onOutletChange,
  availableOutlets = [],
  dateBoundsReady = false,
  onResetFilters,
  startDate,
  endDate,
  trendPeriod = 'monthly',
  dateRangeLabel = 'All Time',
  outletLabel = 'All Outlets',
}) {
  const [outletsState, setOutletsState] = useState(INITIAL_OUTLETS_STATE)
  const [outletsRetryNonce, setOutletsRetryNonce] = useState(0)
  const [drillState, setDrillState] = useState(INITIAL_DRILL_STATE)
  const [drillRetryNonce, setDrillRetryNonce] = useState(0)

  // Stores the last outlet clicked in the leaderboard, scoped to the active global outlet filter.
  const [rowSelection, setRowSelection] = useState({ globalOutlet: selectedOutlet, outlet: null })
  // Stores user choices for the head-to-head comparison dropdowns.
  const [compareSelection, setCompareSelection] = useState({ left: null, right: null })

  const outletsRequestIdRef = useRef(0)
  const drillRequestIdRef = useRef(0)

  const normalizedStart = startDate || undefined
  const normalizedEnd = endDate || undefined
  const outletsKey = `${normalizedStart || ''}|${normalizedEnd || ''}|${outletsRetryNonce}`
  const outletsLoading = outletsState.key !== outletsKey

  // Fetch ALL outlets for the active date range (ignoring global outlet filter)
  // so rankings and side-by-side comparisons stay available.
  useEffect(() => {
    const requestId = ++outletsRequestIdRef.current
    const reqRef = outletsRequestIdRef

    getFilteredSalesOutlets({
      start_date: normalizedStart,
      end_date: normalizedEnd,
    })
      .then((payload) => {
        if (requestId !== reqRef.current) return
        const rows = Array.isArray(payload?.outlets) ? payload.outlets : []
        setOutletsState({
          key: outletsKey,
          outlets: sortOutletsByRevenue(rows),
          error: null,
        })
      })
      .catch((error) => {
        if (requestId !== reqRef.current) return
        setOutletsState({
          key: outletsKey,
          outlets: [],
          error: error?.message || 'Unable to load outlet performance data.',
        })
      })

    return () => {
      reqRef.current += 1
    }
  }, [normalizedStart, normalizedEnd, outletsKey])

  const rankedOutlets = useMemo(
    () => (outletsState.key === outletsKey ? outletsState.outlets : []),
    [outletsState, outletsKey]
  )
  const outletsError = outletsState.key === outletsKey ? outletsState.error : null

  const outletExtremes = useMemo(() => findOutletExtremes(rankedOutlets), [rankedOutlets])
  const topOutletRevenue = rankedOutlets.reduce(
    (max, entry) => Math.max(max, toFiniteNumber(entry.total_revenue) ?? 0),
    0
  )

  // Dropdown options come from shared availableOutlets, falling back to fetched rows.
  const filterOutletOptions = useMemo(() => {
    if (Array.isArray(availableOutlets) && availableOutlets.length > 0) {
      return availableOutlets
    }
    return rankedOutlets.map((entry) => entry.outlet)
  }, [availableOutlets, rankedOutlets])

  // Focused outlet for the drill-down section:
  // 1) Row clicked by user (while global selectedOutlet hasn't changed)
  // 2) Global selectedOutlet filter (when not 'all')
  // 3) Top outlet by revenue for the active date range
  const explicitRowChoice =
    rowSelection.globalOutlet === selectedOutlet ? rowSelection.outlet : null
  const focusedOutletName = useMemo(() => {
    if (rankedOutlets.length === 0) return null
    if (explicitRowChoice && rankedOutlets.some((o) => o.outlet === explicitRowChoice)) {
      return explicitRowChoice
    }
    if (
      selectedOutlet !== 'all' &&
      rankedOutlets.some((o) => o.outlet === selectedOutlet)
    ) {
      return selectedOutlet
    }
    return rankedOutlets[0].outlet
  }, [rankedOutlets, explicitRowChoice, selectedOutlet])

  const focusedOutletRecord = useMemo(
    () => rankedOutlets.find((o) => o.outlet === focusedOutletName) || null,
    [rankedOutlets, focusedOutletName]
  )
  const focusedOutletRank = useMemo(
    () => rankedOutlets.findIndex((o) => o.outlet === focusedOutletName) + 1,
    [rankedOutlets, focusedOutletName]
  )

  // Head-to-head comparison defaults to top 2 outlets by revenue.
  const defaultCompareA = rankedOutlets[0]?.outlet ?? ''
  const defaultCompareB = rankedOutlets[1]?.outlet ?? defaultCompareA
  const compareAName = rankedOutlets.some((o) => o.outlet === compareSelection.left)
    ? compareSelection.left
    : defaultCompareA
  const compareBName = rankedOutlets.some((o) => o.outlet === compareSelection.right)
    ? compareSelection.right
    : defaultCompareB

  const compareARecord = rankedOutlets.find((o) => o.outlet === compareAName) || null
  const compareBRecord = rankedOutlets.find((o) => o.outlet === compareBName) || null
  const compareARank = rankedOutlets.findIndex((o) => o.outlet === compareAName) + 1
  const compareBRank = rankedOutlets.findIndex((o) => o.outlet === compareBName) + 1
  const sameOutletSelected = Boolean(compareAName && compareBName && compareAName === compareBName)
  const comparisonRows = useMemo(
    () => buildComparisonRows(compareARecord, compareBRecord),
    [compareARecord, compareBRecord]
  )

  // Fetch drill-down analytics (trends, categories, top items) for the focused outlet only.
  const drillKey = focusedOutletName
    ? `${focusedOutletName}|${normalizedStart || ''}|${normalizedEnd || ''}|${trendPeriod}|${drillRetryNonce}`
    : null
  const drillLoading = Boolean(drillKey) && drillState.key !== drillKey

  useEffect(() => {
    if (!focusedOutletName || !drillKey) return undefined

    const requestId = ++drillRequestIdRef.current
    const reqRef = drillRequestIdRef
    const filters = {
      outlet: focusedOutletName,
      start_date: normalizedStart,
      end_date: normalizedEnd,
    }

    const requests = [
      {
        key: 'trends',
        label: 'Revenue Trend',
        promise: getFilteredSalesTrends({ ...filters, period: trendPeriod }),
      },
      {
        key: 'categories',
        label: 'Category Breakdown',
        promise: getFilteredSalesCategories(filters),
      },
      {
        key: 'items',
        label: 'Top-Selling Items',
        promise: getFilteredSalesItems(filters),
      },
    ]

    Promise.allSettled(requests.map((item) => item.promise)).then((settled) => {
      if (requestId !== reqRef.current) return

      const nextState = {
        key: drillKey,
        trends: [],
        trendPeriod,
        categories: [],
        items: [],
        errors: [],
      }

      settled.forEach((outcome, index) => {
        const { key, label } = requests[index]
        if (outcome.status === 'rejected') {
          nextState.errors.push({
            key,
            label,
            message: outcome.reason?.message || 'Request failed.',
          })
          return
        }

        const payload = outcome.value
        if (key === 'trends') {
          nextState.trends = Array.isArray(payload?.trends) ? payload.trends : []
          nextState.trendPeriod = payload?.period || trendPeriod
        } else if (key === 'categories') {
          nextState.categories = Array.isArray(payload?.categories) ? payload.categories : []
        } else if (key === 'items') {
          nextState.items = Array.isArray(payload?.items) ? payload.items : []
        }
      })

      setDrillState(nextState)
    })

    return () => {
      reqRef.current += 1
    }
  }, [focusedOutletName, normalizedStart, normalizedEnd, trendPeriod, drillKey])

  const activeDrill = drillState.key === drillKey ? drillState : INITIAL_DRILL_STATE
  const drillAllFailed = !drillLoading && Boolean(drillKey) && activeDrill.errors.length === 3
  const hasActiveFilter = dateRange !== 'all' || selectedOutlet !== 'all'

  function handleSelectOutletRow(outletName) {
    setRowSelection({ globalOutlet: selectedOutlet, outlet: outletName })
  }

  function handleRetryOutlets() {
    setOutletsRetryNonce((value) => value + 1)
  }

  function handleRetryDrill() {
    setDrillRetryNonce((value) => value + 1)
  }

  return (
    <div className="outlets-page">
      {/* Compact Workspace Header */}
      <header className="outlets-header">
        <div className="outlets-heading">
          <p className="outlets-eyebrow">Location Intelligence</p>
          <h1 className="outlets-title">Outlets</h1>
          <p className="outlets-subtitle">
            Rank locations side by side, run head-to-head comparisons, and inspect any single outlet&apos;s performance mix.
          </p>
        </div>

        <div className="outlets-header-meta" aria-label="Active outlets scope">
          <span className="outlets-meta-pill">{dateRangeLabel}</span>
          <span className="outlets-meta-pill">Focus: {outletLabel}</span>
          {!outletsLoading && !outletsError && outletExtremes.outlet_count > 0 && (
            <span className="outlets-meta-pill outlets-meta-pill--accent">
              {outletExtremes.outlet_count} {outletExtremes.outlet_count === 1 ? 'location' : 'locations'} ranked
            </span>
          )}
        </div>
      </header>

      <main className="outlets-content">
        {/* Shared filter bar (uses parent filter state & handlers) */}
        <section className="outlets-filters-bar" aria-label="Outlets filters">
          <div className="outlets-filters-controls">
            <div className="outlets-filter-group">
              <label className="outlets-filter-label" htmlFor="outlets-date-range-filter">
                Date range
              </label>
              <select
                id="outlets-date-range-filter"
                className="outlets-filter-select"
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

            <div className="outlets-filter-group">
              <label className="outlets-filter-label" htmlFor="outlets-outlet-filter">
                Focused outlet
              </label>
              <select
                id="outlets-outlet-filter"
                className="outlets-filter-select"
                value={selectedOutlet}
                onChange={(event) => onOutletChange?.(event.target.value)}
                disabled={filterOutletOptions.length === 0 && selectedOutlet === 'all'}
              >
                <option value="all">All Outlets (auto top)</option>
                {filterOutletOptions.map((outlet) => (
                  <option key={outlet} value={outlet}>
                    {outlet}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="outlets-filters-right">
            <span className="outlets-scope-note">
              Leaderboard always includes all outlets in range
            </span>
            {hasActiveFilter && onResetFilters && (
              <button
                type="button"
                className="outlets-filter-reset"
                onClick={onResetFilters}
              >
                Reset filters
              </button>
            )}
          </div>
        </section>

        {/* Loading state for outlet rankings */}
        {outletsLoading && (
          <section className="outlets-status" role="status" aria-live="polite">
            <span className="outlets-spinner" aria-hidden="true" />
            <div>
              <h2 className="outlets-status-title">Loading outlet leaderboard…</h2>
              <p className="outlets-status-text">
                Fetching revenue and volume across all outlets for {dateRangeLabel}.
              </p>
            </div>
          </section>
        )}

        {/* Error state for outlet rankings */}
        {!outletsLoading && outletsError && (
          <section className="outlets-status outlets-status--error" role="alert">
            <div className="outlets-status-body">
              <h2 className="outlets-status-title">Unable to load outlet data</h2>
              <p className="outlets-status-text">{outletsError}</p>
            </div>
            <button
              type="button"
              className="outlets-retry-btn"
              onClick={handleRetryOutlets}
            >
              Retry
            </button>
          </section>
        )}

        {/* Empty state */}
        {!outletsLoading && !outletsError && rankedOutlets.length === 0 && (
          <section className="outlets-empty-state">
            <h2 className="outlets-section-title">No outlet sales found for this period</h2>
            <p className="outlets-muted">
              Try widening the date range to view outlet rankings and comparisons.
            </p>
          </section>
        )}

        {/* Main Outlets Workspace */}
        {!outletsLoading && !outletsError && rankedOutlets.length > 0 && (
          <>
            {/* 1. Primary Hero Section: Outlet Performance Leaderboard + Visual Comparison */}
            <section className="outlets-section" aria-labelledby="outlets-performance-title">
              <div className="outlets-section-header">
                <div className="outlets-section-heading">
                  <span className="outlets-step-tag">01</span>
                  <div>
                    <h2 id="outlets-performance-title" className="outlets-section-title">
                      Outlet Performance Leaderboard
                    </h2>
                    <p className="outlets-section-subtitle">
                      All locations ranked by total revenue in {dateRangeLabel}. Click any row to update the drill-down inspector.
                    </p>
                  </div>
                </div>

                {outletExtremes.revenue_gap !== null && (
                  <div className="outlets-spread-chip" aria-label="Leader to lowest revenue spread">
                    <span className="outlets-spread-label">Spread (#1 vs #{outletExtremes.outlet_count})</span>
                    <span className="outlets-spread-value">
                      {formatINR(outletExtremes.revenue_gap)}
                      {outletExtremes.revenue_ratio !== null
                        ? ` (${outletExtremes.revenue_ratio.toFixed(2)}×)`
                        : ''}
                    </span>
                  </div>
                )}
              </div>

              <div className="outlets-leaderboard-grid">
                <article className="outlets-table-card" aria-labelledby="outlets-ranking-title">
                  <div className="outlets-table-header">
                    <div>
                      <h3 id="outlets-ranking-title" className="outlets-card-title">
                        Ranked Locations
                      </h3>
                      <p className="outlets-card-subtitle">
                        Inline bars scaled to leading outlet revenue
                      </p>
                    </div>
                    <span className="outlets-card-tag">INR</span>
                  </div>

                  <div className="outlets-table-wrap">
                    <table className="outlets-table outlets-leaderboard-table">
                      <thead>
                        <tr>
                          <th scope="col">Rank</th>
                          <th scope="col">Outlet</th>
                          <th scope="col">Revenue &amp; Share</th>
                          <th scope="col" className="align-right">Units</th>
                          <th scope="col" className="align-right">Avg Price</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rankedOutlets.map((row, index) => {
                          const isSelected = row.outlet === focusedOutletName
                          const barWidth = computeBarPercent(row.total_revenue, topOutletRevenue)

                          return (
                            <tr
                              key={`${row.outlet}-${row.city}`}
                              className={`outlets-table-row ${isSelected ? 'outlets-table-row--selected' : ''}`}
                              onClick={() => handleSelectOutletRow(row.outlet)}
                            >
                              <td className="numeric-cell outlets-rank-cell">
                                <span
                                  className={`outlets-rank ${index === 0 ? 'outlets-rank--top' : ''}`}
                                >
                                  {index + 1}
                                </span>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="outlets-row-btn"
                                  aria-pressed={isSelected}
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    handleSelectOutletRow(row.outlet)
                                  }}
                                >
                                  <span className="outlets-location-meta">
                                    <span className="outlets-location-name">
                                      <span className="outlets-cell-strong">{row.outlet}</span>
                                      {isSelected && (
                                        <span className="outlets-selected-badge">Viewing</span>
                                      )}
                                    </span>
                                    <span className="outlets-location-city">
                                      {row.city || '—'}
                                    </span>
                                  </span>
                                </button>
                              </td>
                              <td className="outlets-bar-cell">
                                <div className="outlets-bar-header">
                                  <span className="outlets-cell-strong numeric-cell">
                                    {formatINR(row.total_revenue)}
                                  </span>
                                  <span className="outlets-bar-share numeric-cell">
                                    {formatShare(row.revenue_share)}
                                  </span>
                                </div>
                                <div className="outlets-bar-track" aria-hidden="true">
                                  <div
                                    className={`outlets-bar-fill ${index === 0 ? 'outlets-bar-fill--top' : ''}`}
                                    style={{ width: `${barWidth}%` }}
                                  />
                                </div>
                              </td>
                              <td className="align-right numeric-cell">
                                {formatNumber(row.units_sold)}
                              </td>
                              <td className="align-right numeric-cell">
                                {formatINR(row.average_selling_price)}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </article>

                <div className="outlets-chart-panel">
                  <OutletComparisonChart outlets={rankedOutlets} />
                </div>
              </div>
            </section>

            {/* 2. Prominent Head-to-Head Comparison Studio */}
            <section className="outlets-section" aria-labelledby="outlets-compare-title">
              <div className="outlets-compare-studio">
                <div className="outlets-compare-hero">
                  <div className="outlets-section-heading">
                    <span className="outlets-step-tag outlets-step-tag--dark">02</span>
                    <div>
                      <h2 id="outlets-compare-title" className="outlets-section-title">
                        Head-to-Head Comparison
                      </h2>
                      <p className="outlets-section-subtitle">
                        Direct matchup of any two outlets across revenue, volume, share, and average selling price.
                      </p>
                    </div>
                  </div>

                  <div className="outlets-matchup-bar">
                    <div className="outlets-corner-card outlets-corner-card--a">
                      <div className="outlets-corner-top">
                        <label className="outlets-corner-label" htmlFor="compare-outlet-a">
                          Outlet A
                        </label>
                        {compareARank > 0 && (
                          <span className="outlets-corner-rank">Rank #{compareARank}</span>
                        )}
                      </div>
                      <select
                        id="compare-outlet-a"
                        className="outlets-filter-select outlets-corner-select"
                        value={compareAName}
                        onChange={(event) =>
                          setCompareSelection((prev) => ({
                            ...prev,
                            left: event.target.value,
                          }))
                        }
                      >
                        {rankedOutlets.map((row) => (
                          <option key={`a-${row.outlet}`} value={row.outlet}>
                            {row.city ? `${row.outlet} (${row.city})` : row.outlet}
                          </option>
                        ))}
                      </select>
                    </div>

                    <span className="outlets-vs-badge" aria-hidden="true">
                      VS
                    </span>

                    <div className="outlets-corner-card outlets-corner-card--b">
                      <div className="outlets-corner-top">
                        <label className="outlets-corner-label" htmlFor="compare-outlet-b">
                          Outlet B
                        </label>
                        {compareBRank > 0 && (
                          <span className="outlets-corner-rank">Rank #{compareBRank}</span>
                        )}
                      </div>
                      <select
                        id="compare-outlet-b"
                        className="outlets-filter-select outlets-corner-select"
                        value={compareBName}
                        onChange={(event) =>
                          setCompareSelection((prev) => ({
                            ...prev,
                            right: event.target.value,
                          }))
                        }
                      >
                        {rankedOutlets.map((row) => (
                          <option key={`b-${row.outlet}`} value={row.outlet}>
                            {row.city ? `${row.outlet} (${row.city})` : row.outlet}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {rankedOutlets.length < 2 && (
                  <div className="outlets-notice" role="status">
                    Only one outlet has data in this period. Widen the date range to compare two distinct outlets.
                  </div>
                )}

                {rankedOutlets.length >= 2 && sameOutletSelected && (
                  <div className="outlets-notice" role="status">
                    Both selectors are set to <strong>{compareAName}</strong>. Choose two different outlets to inspect performance differences.
                  </div>
                )}

                <div className="outlets-table-wrap">
                  <table className="outlets-table outlets-compare-table">
                    <thead>
                      <tr>
                        <th scope="col">Metric</th>
                        <th scope="col" className="align-right">
                          {compareAName || 'Outlet A'}
                        </th>
                        <th scope="col" className="outlets-duel-th">
                          Relative Split
                        </th>
                        <th scope="col">
                          {compareBName || 'Outlet B'}
                        </th>
                        <th scope="col" className="align-right">
                          Diff (A − B)
                        </th>
                        <th scope="col" className="align-right">
                          % Diff vs B
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparisonRows.map((row) => (
                        <tr key={row.key}>
                          <td className="outlets-cell-strong">{row.label}</td>
                          <td
                            className={`align-right numeric-cell ${row.winner === 'a' ? 'outlets-compare-leader' : ''}`}
                          >
                            {row.displayA}
                          </td>
                          <td className="outlets-duel-cell">
                            <div className="outlets-duel-track" aria-hidden="true">
                              <div
                                className="outlets-duel-fill outlets-duel-fill--a"
                                style={{ width: `${row.split.pctA}%` }}
                              />
                              <div
                                className="outlets-duel-fill outlets-duel-fill--b"
                                style={{ width: `${row.split.pctB}%` }}
                              />
                            </div>
                          </td>
                          <td
                            className={`numeric-cell ${row.winner === 'b' ? 'outlets-compare-leader' : ''}`}
                          >
                            {row.displayB}
                          </td>
                          <td
                            className={`align-right numeric-cell outlets-diff outlets-diff--${row.direction}`}
                          >
                            {row.displayDiff}
                          </td>
                          <td
                            className={`align-right numeric-cell outlets-diff outlets-diff--${row.direction}`}
                          >
                            {row.displayPct}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* 3. Focused Outlet Drill-Down Inspector */}
            <section className="outlets-inspector" aria-labelledby="outlets-drilldown-title">
              <div className="outlets-inspector-header">
                <div className="outlets-section-heading">
                  <span className="outlets-step-tag">03</span>
                  <div>
                    <h2 id="outlets-drilldown-title" className="outlets-section-title">
                      Outlet Drill-Down:{' '}
                      <span className="outlets-drilldown-name">
                        {focusedOutletRecord
                          ? focusedOutletRecord.city
                            ? `${focusedOutletRecord.outlet} — ${focusedOutletRecord.city}`
                            : focusedOutletRecord.outlet
                          : '—'}
                      </span>
                    </h2>
                    <p className="outlets-section-subtitle">
                      Revenue trend, category mix, and top-selling items strictly for the focused location.
                    </p>
                  </div>
                </div>

                {focusedOutletRecord && (
                  <div className="outlets-drilldown-pills" aria-label="Selected outlet summary">
                    {focusedOutletRank > 0 && (
                      <span className="outlets-drill-pill outlets-drill-pill--rank">
                        Rank #{focusedOutletRank}
                      </span>
                    )}
                    <span className="outlets-drill-pill">
                      {formatINR(focusedOutletRecord.total_revenue)}
                    </span>
                    <span className="outlets-drill-pill">
                      {formatNumber(focusedOutletRecord.units_sold)} units
                    </span>
                    <span className="outlets-drill-pill">
                      {formatShare(focusedOutletRecord.revenue_share)} share
                    </span>
                    <span className="outlets-drill-pill">
                      {formatINR(focusedOutletRecord.average_selling_price)} avg
                    </span>
                  </div>
                )}
              </div>

              <div className="outlets-inspector-body">
                {drillLoading && (
                  <section className="outlets-status" role="status" aria-live="polite">
                    <span className="outlets-spinner" aria-hidden="true" />
                    <div>
                      <h3 className="outlets-status-title">
                        Loading {focusedOutletName} details…
                      </h3>
                      <p className="outlets-status-text">
                        Fetching trends, categories, and top items for {dateRangeLabel}.
                      </p>
                    </div>
                  </section>
                )}

                {!drillLoading && activeDrill.errors.length > 0 && (
                  <section className="outlets-status outlets-status--error" role="alert">
                    <div className="outlets-status-body">
                      <h3 className="outlets-status-title">
                        {drillAllFailed
                          ? `Unable to load drill-down data for ${focusedOutletName}`
                          : `Some details for ${focusedOutletName} could not be loaded`}
                      </h3>
                      <p className="outlets-status-text">
                        {drillAllFailed
                          ? activeDrill.errors[0]?.message || 'Please check the backend server and retry.'
                          : `Failed sections: ${activeDrill.errors.map((err) => err.label).join(', ')}.`}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="outlets-retry-btn"
                      onClick={handleRetryDrill}
                    >
                      Retry
                    </button>
                  </section>
                )}

                {!drillLoading && !drillAllFailed && (
                  <div className="outlets-drilldown-grid">
                    <div className="outlets-drilldown-full">
                      <RevenueTrendChart
                        trends={activeDrill.trends}
                        period={activeDrill.trendPeriod}
                      />
                    </div>
                    <CategoryBreakdownChart categories={activeDrill.categories} />
                    <TopItemsTable items={activeDrill.items} />
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  )
}

export default OutletsPage
