import { DATE_RANGE_OPTIONS } from '../../utils/dateFilters'
import './TopBar.css'

function TopBar({
  dateRange = 'all',
  onDateRangeChange,
  selectedOutlet = 'all',
  onOutletChange,
  outlets = [],
  dateBoundsReady = false,
}) {
  return (
    <header className="topbar">
      {/* Page heading and welcome message */}
      <div className="topbar-heading">
        <h1 className="topbar-title">Overview</h1>
        <p className="topbar-subtitle">
          Welcome back — monitor café sales trends and outlet performance at a glance.
        </p>
      </div>

      {/* Interactive dashboard filters */}
      <div className="topbar-filters" aria-label="Dashboard filters">
        <div className="filter-group">
          <label className="filter-label" htmlFor="date-range-filter">
            Date range
          </label>
          <select
            id="date-range-filter"
            className="filter-select"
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

        <div className="filter-group">
          <label className="filter-label" htmlFor="outlet-filter">
            Outlet
          </label>
          <select
            id="outlet-filter"
            className="filter-select"
            value={selectedOutlet}
            onChange={(event) => onOutletChange?.(event.target.value)}
            disabled={outlets.length === 0 && selectedOutlet === 'all'}
          >
            <option value="all">All Outlets</option>
            {outlets.map((outlet) => (
              <option key={outlet} value={outlet}>
                {outlet}
              </option>
            ))}
          </select>
        </div>
      </div>
    </header>
  )
}

export default TopBar
