import './Sidebar.css'

// Navigation items kept in an array so adding or reordering links is a one-line change.
const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', active: true },
  { id: 'outlets', label: 'Outlets', active: false },
  { id: 'menu', label: 'Menu & Items', active: false },
  { id: 'assistant', label: 'AI Assistant', active: false },
]

function Sidebar() {
  return (
    <aside className="sidebar">
      {/* Brand identity */}
      <div className="sidebar-brand">
        <div className="sidebar-logo" aria-hidden="true">
          CQ
        </div>
        <div className="sidebar-brand-text">
          <span className="sidebar-brand-name">CaféIQ</span>
          <span className="sidebar-brand-tagline">Sales Intelligence</span>
        </div>
      </div>

      {/* Primary navigation */}
      <nav className="sidebar-nav" aria-label="Main navigation">
        <ul className="sidebar-nav-list">
          {NAV_ITEMS.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={`sidebar-link ${item.active ? 'sidebar-link--active' : ''}`}
                aria-current={item.active ? 'page' : undefined}
                disabled={!item.active}
                title={!item.active ? 'Coming soon' : undefined}
              >
                <span className="sidebar-link-indicator" aria-hidden="true" />
                <span className="sidebar-link-label">{item.label}</span>
                {!item.active && <span className="sidebar-badge">Soon</span>}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {/* Subtle footer note shown on desktop */}
      <div className="sidebar-footer">
        <p className="sidebar-footer-text">Multi-Outlet Analytics</p>
        <p className="sidebar-footer-sub">Workspace v0.1</p>
      </div>
    </aside>
  )
}

export default Sidebar
