import { useMemo, useState } from 'react'
import { DATE_RANGE_OPTIONS } from '../../utils/dateFilters'
import { formatINR, formatNumber } from '../../utils/formatters'
import './MenuItemsPage.css'

const COLUMNS = [
  { key: 'item', label: 'Item', type: 'text', align: 'left' },
  { key: 'category', label: 'Category', type: 'text', align: 'left' },
  { key: 'units_sold', label: 'Units Sold', type: 'number', align: 'right' },
  { key: 'total_revenue', label: 'Revenue', type: 'number', align: 'right' },
  { key: 'average_selling_price', label: 'Average Selling Price', type: 'number', align: 'right' },
]

function toFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function formatShare(value) {
  return typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(1)}%` : '—'
}

function computeBarPercent(value, maxValue) {
  const numeric = toFiniteNumber(value)
  if (numeric <= 0 || maxValue <= 0) return 0
  return Math.min(100, Math.max(4, (numeric / maxValue) * 100))
}

function getSortIndicator(isActive, direction) {
  if (!isActive) return '↕'
  return direction === 'asc' ? '↑' : '↓'
}

function sortItems(rows, sortConfig) {
  const { key, direction } = sortConfig
  const factor = direction === 'asc' ? 1 : -1

  return [...rows].sort((a, b) => {
    let diff
    if (key === 'item' || key === 'category') {
      diff = String(a[key] || '').localeCompare(String(b[key] || ''))
    } else {
      diff = toFiniteNumber(a[key]) - toFiniteNumber(b[key])
    }

    if (diff !== 0) return diff * factor

    // Deterministic tie-breakers: higher revenue first, then alphabetical item name.
    const revTie = toFiniteNumber(b.total_revenue) - toFiniteNumber(a.total_revenue)
    if (revTie !== 0) return revTie
    return String(a.item || '').localeCompare(String(b.item || ''))
  })
}

function MenuItemsPage({
  categories = [],
  items = [],
  dateRange = 'all',
  onDateRangeChange,
  selectedOutlet = 'all',
  onOutletChange,
  availableOutlets = [],
  dateBoundsReady = false,
  onResetFilters,
  dateRangeLabel = 'All Time',
  outletLabel = 'All Outlets',
  loading = false,
  errors = [],
  onRetry,
}) {
  // Local table controls (no extra API calls or duplicate global filters).
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [sortConfig, setSortConfig] = useState({ key: 'total_revenue', direction: 'desc' })

  const safeCategories = useMemo(
    () => (Array.isArray(categories) ? categories.filter((c) => c && typeof c.category === 'string') : []),
    [categories]
  )
  const safeItems = useMemo(
    () => (Array.isArray(items) ? items.filter((i) => i && typeof i.item === 'string') : []),
    [items]
  )
  const safeErrors = Array.isArray(errors) ? errors : []

  // Collect all unique categories from both summaries and item rows, preserving revenue order.
  const categoryOptions = useMemo(() => {
    const seen = new Set()
    const list = []
    for (const entry of safeCategories) {
      if (!seen.has(entry.category)) {
        seen.add(entry.category)
        list.push(entry.category)
      }
    }
    for (const item of safeItems) {
      if (item.category && !seen.has(item.category)) {
        seen.add(item.category)
        list.push(item.category)
      }
    }
    return list
  }, [safeCategories, safeItems])

  // Fall back safely to 'all' if global filters narrow out the previously selected category.
  const effectiveCategory =
    selectedCategory !== 'all' && categoryOptions.includes(selectedCategory)
      ? selectedCategory
      : 'all'

  // Summary totals for the "All Categories" chip.
  const totalCategoryRevenue = useMemo(
    () => safeCategories.reduce((sum, entry) => sum + toFiniteNumber(entry.total_revenue), 0),
    [safeCategories]
  )
  const totalCategoryUnits = useMemo(
    () => safeCategories.reduce((sum, entry) => sum + toFiniteNumber(entry.units_sold), 0),
    [safeCategories]
  )
  const topCategoryRevenue = useMemo(
    () => safeCategories.reduce((max, entry) => Math.max(max, toFiniteNumber(entry.total_revenue)), 0),
    [safeCategories]
  )

  // Client-side search, category filtering, and sorting.
  const normalizedQuery = searchQuery.trim().toLowerCase()
  const filteredAndSortedItems = useMemo(() => {
    const filtered = safeItems.filter((entry) => {
      if (effectiveCategory !== 'all' && entry.category !== effectiveCategory) {
        return false
      }
      if (!normalizedQuery) return true
      const itemName = String(entry.item || '').toLowerCase()
      const categoryName = String(entry.category || '').toLowerCase()
      return itemName.includes(normalizedQuery) || categoryName.includes(normalizedQuery)
    })

    return sortItems(filtered, sortConfig)
  }, [safeItems, effectiveCategory, normalizedQuery, sortConfig])

  const hasAnyData = safeCategories.length > 0 || safeItems.length > 0
  const allFailed = !loading && safeErrors.length > 0 && !hasAnyData
  const hasGlobalFilter = dateRange !== 'all' || selectedOutlet !== 'all'
  const hasLocalFilter = normalizedQuery !== '' || effectiveCategory !== 'all'

  function handleToggleCategoryChip(categoryName) {
    setSelectedCategory((prev) => (prev === categoryName ? 'all' : categoryName))
  }

  function handleSort(columnKey, columnType) {
    setSortConfig((prev) => {
      if (prev.key === columnKey) {
        return {
          key: columnKey,
          direction: prev.direction === 'asc' ? 'desc' : 'asc',
        }
      }
      // Text columns start A→Z; numeric columns start highest→lowest.
      return {
        key: columnKey,
        direction: columnType === 'text' ? 'asc' : 'desc',
      }
    })
  }

  function handleClearSearch() {
    setSearchQuery('')
  }

  function handleClearLocalFilters() {
    setSearchQuery('')
    setSelectedCategory('all')
  }

  return (
    <div className="menu-page">
      {/* 1. Compact Header */}
      <header className="menu-header">
        <div className="menu-heading">
          <p className="menu-eyebrow">Menu Analytics</p>
          <h1 className="menu-title">Menu &amp; Items</h1>
          <p className="menu-subtitle">
            Browse category contribution, units sold, revenue, and average selling prices.
          </p>
        </div>

        <div className="menu-meta" aria-label="Active menu scope">
          <span className="menu-meta-pill">{dateRangeLabel}</span>
          <span className="menu-meta-pill">{outletLabel}</span>
          {!loading && !allFailed && (
            <span className="menu-meta-pill menu-meta-pill--accent">
              {safeItems.length} {safeItems.length === 1 ? 'item' : 'items'}
            </span>
          )}
        </div>
      </header>

      <main className="menu-content">
        {/* Shared filter bar (reuses App.jsx state & handlers) */}
        <section className="menu-filters-bar" aria-label="Menu filters">
          <div className="menu-filters-controls">
            <div className="menu-filter-group">
              <label className="menu-filter-label" htmlFor="menu-date-range-filter">
                Date range
              </label>
              <select
                id="menu-date-range-filter"
                className="menu-filter-select"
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

            <div className="menu-filter-group">
              <label className="menu-filter-label" htmlFor="menu-outlet-filter">
                Outlet
              </label>
              <select
                id="menu-outlet-filter"
                className="menu-filter-select"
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

          {hasGlobalFilter && onResetFilters && (
            <button
              type="button"
              className="menu-filter-reset"
              onClick={onResetFilters}
            >
              Reset filters
            </button>
          )}
        </section>

        {/* Loading state */}
        {loading && (
          <section className="menu-status" role="status" aria-live="polite">
            <span className="menu-spinner" aria-hidden="true" />
            <div>
              <h2 className="menu-status-title">Loading menu analytics…</h2>
              <p className="menu-status-text">
                Fetching categories and items for {dateRangeLabel} · {outletLabel}.
              </p>
            </div>
          </section>
        )}

        {/* Error state (full or partial) */}
        {!loading && safeErrors.length > 0 && (
          <section className="menu-status menu-status--error" role="alert">
            <div className="menu-status-body">
              <h2 className="menu-status-title">
                {allFailed
                  ? 'Unable to load menu data'
                  : 'Some menu sections could not be loaded'}
              </h2>
              <p className="menu-status-text">
                {allFailed
                  ? safeErrors[0]?.message || 'Please check the backend server and retry.'
                  : `Failed sections: ${safeErrors.map((err) => err.label).join(', ')}.`}
              </p>
            </div>
            {onRetry && (
              <button type="button" className="menu-retry-btn" onClick={onRetry}>
                Retry
              </button>
            )}
          </section>
        )}

        {/* Empty state */}
        {!loading && !allFailed && !hasAnyData && (
          <section className="menu-empty-state">
            <h2 className="menu-section-title">No menu sales found for this period</h2>
            <p className="menu-muted">
              Try widening the date range or switching back to All Outlets.
            </p>
          </section>
        )}

        {/* Main table-first workspace */}
        {!loading && !allFailed && hasAnyData && (
          <>
            {/* 2. Compact Category Summary Strip */}
            {safeCategories.length > 0 && (
              <section className="menu-section" aria-labelledby="menu-categories-title">
                <div className="menu-section-header">
                  <div>
                    <h2 id="menu-categories-title" className="menu-section-title">
                      Categories
                    </h2>
                    <p className="menu-section-subtitle">
                      Click any category to filter the menu table below.
                    </p>
                  </div>
                </div>

                <div className="menu-category-grid" role="group" aria-label="Filter items by category">
                  <button
                    type="button"
                    className={`menu-category-chip ${effectiveCategory === 'all' ? 'menu-category-chip--active' : ''}`}
                    aria-pressed={effectiveCategory === 'all'}
                    onClick={() => setSelectedCategory('all')}
                  >
                    <div className="menu-chip-top">
                      <span className="menu-chip-name">All Categories</span>
                      <span className="menu-chip-share">
                        {totalCategoryRevenue > 0 ? '100.0%' : '—'}
                      </span>
                    </div>
                    <p className="menu-chip-revenue">{formatINR(totalCategoryRevenue)}</p>
                    <span className="menu-chip-units">
                      {formatNumber(totalCategoryUnits)} units sold
                    </span>
                    <div className="menu-chip-bar-track" aria-hidden="true">
                      <div className="menu-chip-bar-fill" style={{ width: '100%' }} />
                    </div>
                  </button>

                  {safeCategories.map((entry) => {
                    const isActive = effectiveCategory === entry.category
                    const barWidth = computeBarPercent(entry.total_revenue, topCategoryRevenue)

                    return (
                      <button
                        key={entry.category}
                        type="button"
                        className={`menu-category-chip ${isActive ? 'menu-category-chip--active' : ''}`}
                        aria-pressed={isActive}
                        onClick={() => handleToggleCategoryChip(entry.category)}
                      >
                        <div className="menu-chip-top">
                          <span className="menu-chip-name">{entry.category}</span>
                          <span className="menu-chip-share">
                            {formatShare(entry.revenue_share)}
                          </span>
                        </div>
                        <p className="menu-chip-revenue">{formatINR(entry.total_revenue)}</p>
                        <span className="menu-chip-units">
                          {formatNumber(entry.units_sold)} units sold
                        </span>
                        <div className="menu-chip-bar-track" aria-hidden="true">
                          <div
                            className="menu-chip-bar-fill"
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </button>
                    )
                  })}
                </div>
              </section>
            )}

            {/* 3. Searchable & Sortable Menu Items Table */}
            <section className="menu-table-card" aria-labelledby="menu-items-title">
              <div className="menu-table-header">
                <div>
                  <h2 id="menu-items-title" className="menu-section-title">
                    Menu Items
                  </h2>
                  <p className="menu-section-subtitle">
                    Click column headers to sort. Default order is revenue descending.
                  </p>
                </div>

                <span className="menu-result-count" aria-live="polite">
                  Showing {filteredAndSortedItems.length} of {safeItems.length}{' '}
                  {safeItems.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              <div className="menu-table-toolbar">
                <div className="menu-search-wrap">
                  <label className="menu-sr-only" htmlFor="menu-search-input">
                    Search menu items or categories
                  </label>
                  <input
                    id="menu-search-input"
                    type="search"
                    className="menu-search-input"
                    placeholder="Search by item or category…"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="menu-clear-search-btn"
                      onClick={handleClearSearch}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {safeItems.length === 0 ? (
                <div className="menu-table-empty">
                  <p>No menu item sales are available for this period.</p>
                </div>
              ) : filteredAndSortedItems.length === 0 ? (
                <div className="menu-table-empty">
                  <p>No items match your current search or category filter.</p>
                  {hasLocalFilter && (
                    <button
                      type="button"
                      className="menu-inline-reset-btn"
                      onClick={handleClearLocalFilters}
                    >
                      Clear search &amp; category
                    </button>
                  )}
                </div>
              ) : (
                <div className="menu-table-wrap">
                  <table className="menu-table">
                    <thead>
                      <tr>
                        {COLUMNS.map((col) => {
                          const isActive = sortConfig.key === col.key
                          const ariaSort = isActive
                            ? sortConfig.direction === 'asc'
                              ? 'ascending'
                              : 'descending'
                            : 'none'

                          return (
                            <th
                              key={col.key}
                              scope="col"
                              aria-sort={ariaSort}
                              className={col.align === 'right' ? 'align-right' : undefined}
                            >
                              <button
                                type="button"
                                className={`menu-sort-btn ${isActive ? 'menu-sort-btn--active' : ''} ${col.align === 'right' ? 'menu-sort-btn--right' : ''}`}
                                onClick={() => handleSort(col.key, col.type)}
                              >
                                <span>{col.label}</span>
                                <span className="menu-sort-icon" aria-hidden="true">
                                  {getSortIndicator(isActive, sortConfig.direction)}
                                </span>
                              </button>
                            </th>
                          )
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAndSortedItems.map((entry, index) => (
                        <tr key={`${entry.item}-${entry.category ?? index}`}>
                          <td>
                            <div className="menu-item-name">
                              <span className="menu-item-rank" aria-hidden="true">
                                {index + 1}
                              </span>
                              <span className="menu-cell-strong">{entry.item}</span>
                            </div>
                          </td>
                          <td>
                            <span className="menu-category-pill">
                              {entry.category || '—'}
                            </span>
                          </td>
                          <td className="align-right numeric-cell">
                            {formatNumber(entry.units_sold)}
                          </td>
                          <td className="align-right numeric-cell menu-cell-strong">
                            {formatINR(entry.total_revenue)}
                          </td>
                          <td className="align-right numeric-cell">
                            {formatINR(entry.average_selling_price)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  )
}

export default MenuItemsPage
