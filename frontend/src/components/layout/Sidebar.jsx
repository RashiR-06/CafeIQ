import './Sidebar.css'

// Navigation items kept in an array so adding or reordering links is a one-line change.
const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', enabled: true },
  { id: 'reports', label: 'Reports & Insights', enabled: true },
  { id: 'outlets', label: 'Outlets', enabled: false },
  { id: 'menu', label: 'Menu & Items', enabled: false },
  { id: 'assistant', label: 'AI Assistant', enabled: true },
]

function Sidebar({ activeView = 'overview', onNavigate }) {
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
          {NAV_ITEMS.map((item) => {
            const isActive = item.id === activeView

            return (
              <li key={item.id}>
                <button
                  type="button"
                  className={`sidebar-link ${isActive ? 'sidebar-link--active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  disabled={!item.enabled}
                  title={!item.enabled ? 'Coming soon' : undefined}
                  onClick={() => item.enabled && onNavigate?.(item.id)}
                >
                  <span className="sidebar-link-indicator" aria-hidden="true" />
                  <span className="sidebar-link-label">{item.label}</span>
                  {!item.enabled && <span className="sidebar-badge">Soon</span>}
                </button>
              </li>
            )
          })}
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
