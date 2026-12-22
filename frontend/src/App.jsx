import { useEffect, useRef, useState } from 'react'
import Sidebar from './components/layout/Sidebar'
import TopBar from './components/layout/TopBar'
import AiAssistant from './components/assistant/AiAssistant'
import ReportsPage from './components/reports/ReportsPage'
import OutletsPage from './components/outlets/OutletsPage'
import MenuItemsPage from './components/menu/MenuItemsPage'
import KpiGrid from './components/dashboard/KpiGrid'
import RevenueTrendChart from './components/charts/RevenueTrendChart'
import CategoryBreakdownChart from './components/charts/CategoryBreakdownChart'
import OutletComparisonChart from './components/charts/OutletComparisonChart'
import TopItemsTable from './components/dashboard/TopItemsTable'
import InsightsPanel from './components/dashboard/InsightsPanel'
import {
  getFilteredSalesCategories,
  getFilteredSalesItems,
  getFilteredSalesOutlets,
  getFilteredSalesSummary,
  getFilteredSalesTrends,
  getSalesSummary,
} from './services/api'
import './App.css'

const INITIAL_DATA = {
  kpis: null,
  summary: null,
  trends: [],
  trendPeriod: 'monthly',
  categories: [],
  outlets: [],
  items: [],
}

const INITIAL_META = {
  outlets: [],
  earliestDate: null,
  latestDate: null,
}

const DATE_RANGE_LABELS = {
  all: 'All Time',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  '6m': 'Last 6 months',
  '12m': 'Last 12 months',
}

// Timezone-safe UTC date math on ISO "YYYY-MM-DD" strings.
function subtractDays(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  dt.setUTCDate(dt.getUTCDate() - days)
  return dt.toISOString().slice(0, 10)
}

function subtractMonthsStart(isoDate, monthsBack) {
  const [y, m] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1 - monthsBack, 1))
  return dt.toISOString().slice(0, 10)
}

// Converts a selected dropdown preset into inclusive API start_date/end_date bounds
// anchored to the dataset's latest available date (not today's wall clock).
function resolveDateFilter(dateRange, latestDate, earliestDate) {
  if (dateRange === 'all' || !latestDate) {
    return {
      start_date: undefined,
      end_date: undefined,
      trendPeriod: 'monthly',
      label: earliestDate && latestDate ? `${earliestDate} to ${latestDate}` : null,
    }
  }

  let startDate = earliestDate
  let trendPeriod = 'monthly'

  if (dateRange === '30d') {
    startDate = subtractDays(latestDate, 29)
    trendPeriod = 'daily'
  } else if (dateRange === '90d') {
    startDate = subtractDays(latestDate, 89)
    trendPeriod = 'daily'
  } else if (dateRange === '6m') {
    startDate = subtractMonthsStart(latestDate, 5)
    trendPeriod = 'monthly'
  } else if (dateRange === '12m') {
    startDate = subtractMonthsStart(latestDate, 11)
    trendPeriod = 'monthly'
  }

  if (earliestDate && startDate && startDate < earliestDate) {
    startDate = earliestDate
  }

  return {
    start_date: startDate,
    end_date: latestDate,
    trendPeriod,
    label: startDate ? `${startDate} to ${latestDate}` : null,
  }
}

// Derives the headline KPI object from filtered summary + filtered outlets responses.
function buildKpisFromFiltered(summary, outlets) {
  if (!summary) return null
  const topOutlet = Array.isArray(outlets) && outlets.length > 0 ? outlets[0] : null
  const totalUnits = Number.isFinite(summary.total_units_sold) ? summary.total_units_sold : 0
  const totalRevenue = Number.isFinite(summary.total_revenue) ? summary.total_revenue : 0

  return {
    total_revenue: totalRevenue,
    units_sold: totalUnits,
    average_item_price: totalUnits > 0 ? totalRevenue / totalUnits : 0,
    top_outlet: topOutlet
      ? { name: topOutlet.outlet, revenue: topOutlet.total_revenue }
      : { name: null, revenue: 0 },
  }
}

// Fetches all five filtered Overview endpoints in parallel so every section stays in sync.
async function fetchDashboardSnapshot(dateRange, selectedOutlet, meta) {
  const { start_date, end_date, trendPeriod, label } = resolveDateFilter(
    dateRange,
    meta.latestDate,
    meta.earliestDate
  )

  const filters = {
    outlet: selectedOutlet !== 'all' ? selectedOutlet : undefined,
    start_date,
    end_date,
  }

  const requests = [
    { key: 'summary', label: 'Summary', promise: getFilteredSalesSummary(filters) },
    {
      key: 'trends',
      label: 'Revenue Trend',
      promise: getFilteredSalesTrends({ ...filters, period: trendPeriod }),
    },
    { key: 'categories', label: 'Categories', promise: getFilteredSalesCategories(filters) },
    { key: 'outlets', label: 'Outlets', promise: getFilteredSalesOutlets(filters) },
    { key: 'items', label: 'Top Items', promise: getFilteredSalesItems(filters) },
  ]

  const settled = await Promise.allSettled(requests.map((item) => item.promise))
  const data = { ...INITIAL_DATA, trendPeriod }
  const errors = []

  settled.forEach((outcome, index) => {
    const { key, label: sectionLabel } = requests[index]

    if (outcome.status === 'rejected') {
      errors.push({
        key,
        label: sectionLabel,
        message: outcome.reason?.message || 'Request failed.',
      })
      return
    }

    const payload = outcome.value
    if (key === 'summary') {
      data.summary = payload
    } else if (key === 'trends') {
      data.trends = Array.isArray(payload?.trends) ? payload.trends : []
      data.trendPeriod = payload?.period || trendPeriod
    } else if (key === 'categories') {
      data.categories = Array.isArray(payload?.categories) ? payload.categories : []
    } else if (key === 'outlets') {
      data.outlets = Array.isArray(payload?.outlets) ? payload.outlets : []
    } else if (key === 'items') {
      data.items = Array.isArray(payload?.items) ? payload.items : []
    }
  })

  data.kpis = buildKpisFromFiltered(data.summary, data.outlets)

  return { data, errors, dateRangeLabel: label }
}

function App() {
  const [activeView, setActiveView] = useState('overview')
  const [assistantMessages, setAssistantMessages] = useState([])
  const [datasetMeta, setDatasetMeta] = useState(INITIAL_META)
  const [dateRange, setDateRange] = useState('all')
  const [selectedOutlet, setSelectedOutlet] = useState('all')
  const [dashboardData, setDashboardData] = useState(INITIAL_DATA)
  const [activeDateRangeLabel, setActiveDateRangeLabel] = useState(null)
  const [loading, setLoading] = useState(true)
  const [errors, setErrors] = useState([])
  const requestIdRef = useRef(0)

  // Initial load: fetch dataset metadata (outlets & date bounds) and initial All Time view.
  useEffect(() => {
    const requestId = ++requestIdRef.current
    const reqRef = requestIdRef

    Promise.all([
      getSalesSummary().catch(() => null),
      fetchDashboardSnapshot('all', 'all', INITIAL_META),
    ]).then(([metaSummary, snapshot]) => {
      if (requestId !== reqRef.current) return

      const nextMeta = metaSummary
        ? {
            outlets: Array.isArray(metaSummary.outlets) ? metaSummary.outlets : [],
            earliestDate: metaSummary.earliest_date || null,
            latestDate: metaSummary.latest_date || null,
          }
        : INITIAL_META

      setDatasetMeta(nextMeta)
      setDashboardData(snapshot.data)
      setErrors(snapshot.errors)
      setActiveDateRangeLabel(
        snapshot.dateRangeLabel ||
          (nextMeta.earliestDate && nextMeta.latestDate
            ? `${nextMeta.earliestDate} to ${nextMeta.latestDate}`
            : null)
      )
      setLoading(false)
    })

    return () => {
      reqRef.current += 1
    }
  }, [])

  async function applyFilters(nextDateRange, nextOutlet, metaOverride = datasetMeta) {
    const requestId = ++requestIdRef.current
    setDateRange(nextDateRange)
    setSelectedOutlet(nextOutlet)
    setLoading(true)
    setErrors([])

    let activeMeta = metaOverride
    if (!activeMeta.latestDate || activeMeta.outlets.length === 0) {
      const metaSummary = await getSalesSummary().catch(() => null)
      if (requestId !== requestIdRef.current) return
      if (metaSummary) {
        activeMeta = {
          outlets: Array.isArray(metaSummary.outlets) ? metaSummary.outlets : [],
          earliestDate: metaSummary.earliest_date || null,
          latestDate: metaSummary.latest_date || null,
        }
        setDatasetMeta(activeMeta)
      }
    }

    const snapshot = await fetchDashboardSnapshot(nextDateRange, nextOutlet, activeMeta)
    if (requestId !== requestIdRef.current) return

    setDashboardData(snapshot.data)
    setErrors(snapshot.errors)
    setActiveDateRangeLabel(snapshot.dateRangeLabel)
    setLoading(false)
  }

  function handleDateRangeChange(nextDateRange) {
    applyFilters(nextDateRange, selectedOutlet)
  }

  function handleOutletChange(nextOutlet) {
    applyFilters(dateRange, nextOutlet)
  }

  function handleResetFilters() {
    applyFilters('all', 'all')
  }

  function handleRetry() {
    applyFilters(dateRange, selectedOutlet)
  }

  const allRequestsFailed = !loading && errors.length === 5
  const hasActiveFilter = dateRange !== 'all' || selectedOutlet !== 'all'
  const dateLabel = DATE_RANGE_LABELS[dateRange] || 'All Time'
  const outletLabel = selectedOutlet === 'all' ? 'All Outlets' : selectedOutlet
  const resolvedFilterBounds = resolveDateFilter(
    dateRange,
    datasetMeta.latestDate,
    datasetMeta.earliestDate
  )
  const exportFilters = {
    outlet: selectedOutlet !== 'all' ? selectedOutlet : undefined,
    start_date: resolvedFilterBounds.start_date,
    end_date: resolvedFilterBounds.end_date,
  }
  const reportDateRangeLabel = activeDateRangeLabel || dateLabel

  return (
    <div className="app-shell">
      {/* Left sidebar on desktop; compact top bar on tablet and mobile */}
      <Sidebar activeView={activeView} onNavigate={setActiveView} />

      {/* Main workspace area */}
      {activeView === 'assistant' ? (
        <AiAssistant
          messages={assistantMessages}
          onMessagesChange={setAssistantMessages}
        />
      ) : activeView === 'reports' ? (
        <ReportsPage
          summary={dashboardData.summary}
          categories={dashboardData.categories}
          outlets={dashboardData.outlets}
          items={dashboardData.items}
          trends={dashboardData.trends}
          trendPeriod={dashboardData.trendPeriod}
          dateRange={dateRange}
          onDateRangeChange={handleDateRangeChange}
          selectedOutlet={selectedOutlet}
          onOutletChange={handleOutletChange}
          availableOutlets={datasetMeta.outlets}
          dateBoundsReady={Boolean(datasetMeta.latestDate)}
          onResetFilters={handleResetFilters}
          outletLabel={outletLabel}
          dateRangeLabel={reportDateRangeLabel}
          exportFilters={exportFilters}
          loading={loading}
          errors={errors}
          onRetry={handleRetry}
        />
      ) : activeView === 'outlets' ? (
        <OutletsPage
          dateRange={dateRange}
          onDateRangeChange={handleDateRangeChange}
          selectedOutlet={selectedOutlet}
          onOutletChange={handleOutletChange}
          availableOutlets={datasetMeta.outlets}
          dateBoundsReady={Boolean(datasetMeta.latestDate)}
          onResetFilters={handleResetFilters}
          startDate={resolvedFilterBounds.start_date}
          endDate={resolvedFilterBounds.end_date}
          trendPeriod={resolvedFilterBounds.trendPeriod}
          dateRangeLabel={reportDateRangeLabel}
          outletLabel={outletLabel}
        />
      ) : activeView === 'menu' ? (
        <MenuItemsPage
          categories={dashboardData.categories}
          items={dashboardData.items}
          dateRange={dateRange}
          onDateRangeChange={handleDateRangeChange}
          selectedOutlet={selectedOutlet}
          onOutletChange={handleOutletChange}
          availableOutlets={datasetMeta.outlets}
          dateBoundsReady={Boolean(datasetMeta.latestDate)}
          onResetFilters={handleResetFilters}
          dateRangeLabel={reportDateRangeLabel}
          outletLabel={outletLabel}
          loading={loading}
          errors={errors.filter((err) => err.key === 'categories' || err.key === 'items')}
          onRetry={handleRetry}
        />
      ) : (
        <div className="app-main">
          <TopBar
            dateRange={dateRange}
            onDateRangeChange={handleDateRangeChange}
            selectedOutlet={selectedOutlet}
            onOutletChange={handleOutletChange}
            outlets={datasetMeta.outlets}
            dateBoundsReady={Boolean(datasetMeta.latestDate)}
          />

          <main className="dashboard-content">
          {/* Active filter summary strip */}
          <div className="active-filters-bar" aria-live="polite">
            <p className="active-filters-text">
              Showing: <strong>{dateLabel}</strong> · <strong>{outletLabel}</strong>
              {activeDateRangeLabel ? ` (${activeDateRangeLabel})` : ''}
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                className="active-filters-reset"
                onClick={handleResetFilters}
              >
                Reset filters
              </button>
            )}
          </div>

          {/* Loading state */}
          {loading && (
            <section className="status-card status-card--loading" role="status" aria-live="polite">
              <span className="status-spinner" aria-hidden="true" />
              <div>
                <h2 className="status-title">Loading CaféIQ dashboard…</h2>
                <p className="status-text">
                  Fetching live sales analytics for {dateLabel} · {outletLabel}.
                </p>
              </div>
            </section>
          )}

          {/* Error banner (shown for both full and partial request failures) */}
          {!loading && errors.length > 0 && (
            <section className="status-card status-card--error" role="alert">
              <div className="status-body">
                <h2 className="status-title">
                  {allRequestsFailed
                    ? 'Unable to load dashboard data'
                    : 'Some dashboard sections could not be loaded'}
                </h2>
                <p className="status-text">
                  {allRequestsFailed
                    ? errors[0].message
                    : `Failed sections: ${errors.map((err) => err.label).join(', ')}. Other sections are still shown below.`}
                </p>
              </div>
              <button
                type="button"
                className="status-retry-button"
                onClick={handleRetry}
              >
                Retry
              </button>
            </section>
          )}

          {/* Render dashboard sections once loaded (unless every endpoint failed) */}
          {!loading && !allRequestsFailed && (
            <>
              <KpiGrid
                kpis={dashboardData.kpis}
                summary={dashboardData.summary}
                outletCount={dashboardData.outlets.length}
                dateRangeLabel={activeDateRangeLabel}
              />

              <section className="charts-section" aria-labelledby="charts-section-title">
                <div className="charts-section-header">
                  <h2 id="charts-section-title" className="charts-section-title">
                    Sales Analytics
                  </h2>
                </div>

                <div className="charts-layout">
                  <div className="charts-layout-full">
                    <RevenueTrendChart
                      trends={dashboardData.trends}
                      period={dashboardData.trendPeriod}
                    />
                  </div>
                  <CategoryBreakdownChart categories={dashboardData.categories} />
                  <OutletComparisonChart outlets={dashboardData.outlets} />
                </div>
              </section>

              <section className="details-section" aria-labelledby="details-section-title">
                <div className="details-section-header">
                  <h2 id="details-section-title" className="details-section-title">
                    Menu &amp; Insights
                  </h2>
                </div>

                <div className="details-layout">
                  <TopItemsTable items={dashboardData.items} />
                  <InsightsPanel
                    categories={dashboardData.categories}
                    outlets={dashboardData.outlets}
                    items={dashboardData.items}
                  />
                </div>
              </section>
            </>
          )}
        </main>
        </div>
      )}
    </div>
  )
}

export default App
