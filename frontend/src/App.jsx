import Sidebar from './components/layout/Sidebar'
import TopBar from './components/layout/TopBar'
import KpiGrid from './components/dashboard/KpiGrid'
import RevenueTrendChart from './components/charts/RevenueTrendChart'
import CategoryBreakdownChart from './components/charts/CategoryBreakdownChart'
import OutletComparisonChart from './components/charts/OutletComparisonChart'
import TopItemsTable from './components/dashboard/TopItemsTable'
import InsightsPanel from './components/dashboard/InsightsPanel'
import { MOCK_SALES_ROWS } from './data/mockSalesData'
import './App.css'

function App() {
  return (
    <div className="app-shell">
      {/* Left sidebar on desktop; compact top bar on tablet and mobile */}
      <Sidebar />

      {/* Main workspace area */}
      <div className="app-main">
        <TopBar />

        <main className="dashboard-content">
          {/* KPI summary row powered by clearly labelled mock sample data */}
          <KpiGrid salesRows={MOCK_SALES_ROWS} isMockData />

          {/* Recharts analytics section powered by the same illustrative mock data */}
          <section className="charts-section" aria-labelledby="charts-section-title">
            <div className="charts-section-header">
              <h2 id="charts-section-title" className="charts-section-title">
                Sales Analytics
              </h2>
              <span className="charts-mock-badge">Illustrative Mock Data</span>
            </div>

            <div className="charts-layout">
              <div className="charts-layout-full">
                <RevenueTrendChart salesRows={MOCK_SALES_ROWS} isMockData />
              </div>
              <CategoryBreakdownChart salesRows={MOCK_SALES_ROWS} isMockData />
              <OutletComparisonChart salesRows={MOCK_SALES_ROWS} isMockData />
            </div>
          </section>

          {/* Top-selling items table and rule-based sample insights panel */}
          <section className="details-section" aria-labelledby="details-section-title">
            <div className="details-section-header">
              <h2 id="details-section-title" className="details-section-title">
                Menu &amp; Insights
              </h2>
              <span className="section-mock-badge">Illustrative Mock Data</span>
            </div>

            <div className="details-layout">
              <TopItemsTable salesRows={MOCK_SALES_ROWS} isMockData />
              <InsightsPanel salesRows={MOCK_SALES_ROWS} isMockData />
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}

export default App
