import './TopBar.css'

function TopBar() {
  return (
    <header className="topbar">
      {/* Page heading and welcome message */}
      <div className="topbar-heading">
        <h1 className="topbar-title">Overview</h1>
        <p className="topbar-subtitle">
          Welcome back — monitor café sales trends and outlet performance at a glance.
        </p>
      </div>

      {/* Visual placeholder filters (wired to real data in a future milestone) */}
      <div className="topbar-filters" aria-label="Dashboard filters">
        <div className="filter-group">
          <label className="filter-label" htmlFor="date-range-filter">
            Date range
          </label>
          <select
            id="date-range-filter"
            className="filter-select"
            defaultValue="30d"
            disabled
            title="Filter functionality will be added in a later step"
          >
            <option value="30d">Last 30 days</option>
          </select>
        </div>

        <div className="filter-group">
          <label className="filter-label" htmlFor="outlet-filter">
            Outlet
          </label>
          <select
            id="outlet-filter"
            className="filter-select"
            defaultValue="all"
            disabled
            title="Filter functionality will be added in a later step"
          >
            <option value="all">All Outlets</option>
          </select>
        </div>
      </div>
    </header>
  )
}

export default TopBar
