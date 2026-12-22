import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import OutletsPage from '../OutletsPage'

// Mock ResponsiveContainer to avoid jsdom 0x0 size warnings while rendering chart internals.
vi.mock('recharts', async () => {
  const actual = await vi.importActual('recharts')
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => (
      <div style={{ width: 640, height: 280 }}>{children}</div>
    ),
  }
})

// Intentionally unsorted to verify OutletsPage sorts strictly by revenue descending.
const UNSORTED_OUTLETS = [
  {
    outlet: 'Indiranagar',
    city: 'Bengaluru',
    units_sold: 40,
    total_revenue: 8000,
    revenue_share: 20,
    average_selling_price: 200,
  },
  {
    outlet: 'Bandra',
    city: 'Mumbai',
    units_sold: 100,
    total_revenue: 20000,
    revenue_share: 50,
    average_selling_price: 200,
  },
  {
    outlet: 'Koregaon Park',
    city: 'Pune',
    units_sold: 80,
    total_revenue: 12000,
    revenue_share: 30,
    average_selling_price: 150,
  },
]

const DRILL_DATA_BY_OUTLET = {
  Bandra: {
    trends: {
      period: 'monthly',
      trends: [
        { date: '2026-10', units_sold: 45, total_revenue: 9000 },
        { date: '2026-11', units_sold: 55, total_revenue: 11000 },
      ],
    },
    categories: {
      categories: [
        { category: 'Coffee', units_sold: 60, total_revenue: 14000, revenue_share: 70, average_selling_price: 233.33 },
        { category: 'Bakery', units_sold: 40, total_revenue: 6000, revenue_share: 30, average_selling_price: 150 },
      ],
    },
    items: {
      items: [
        { item: 'Cold Brew', category: 'Coffee', units_sold: 35, total_revenue: 8400, revenue_share: 42, average_selling_price: 240 },
        { item: 'Croissant', category: 'Bakery', units_sold: 40, total_revenue: 6000, revenue_share: 30, average_selling_price: 150 },
      ],
    },
  },
  'Koregaon Park': {
    trends: {
      period: 'monthly',
      trends: [
        { date: '2026-10', units_sold: 35, total_revenue: 5250 },
        { date: '2026-11', units_sold: 45, total_revenue: 6750 },
      ],
    },
    categories: {
      categories: [
        { category: 'Tea', units_sold: 80, total_revenue: 12000, revenue_share: 100, average_selling_price: 150 },
      ],
    },
    items: {
      items: [
        { item: 'Matcha Latte', category: 'Tea', units_sold: 50, total_revenue: 7500, revenue_share: 62.5, average_selling_price: 150 },
      ],
    },
  },
  Indiranagar: {
    trends: {
      period: 'monthly',
      trends: [{ date: '2026-11', units_sold: 40, total_revenue: 8000 }],
    },
    categories: {
      categories: [
        { category: 'Coffee', units_sold: 40, total_revenue: 8000, revenue_share: 100, average_selling_price: 200 },
      ],
    },
    items: {
      items: [
        { item: 'Flat White', category: 'Coffee', units_sold: 40, total_revenue: 8000, revenue_share: 100, average_selling_price: 200 },
      ],
    },
  },
}

function makeResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function createOutletsFetchMock() {
  return vi.fn(async (url) => {
    const parsed = new URL(url)
    const outlet = parsed.searchParams.get('outlet')

    if (parsed.pathname === '/sales/filtered-outlets') {
      return makeResponse({ outlets: UNSORTED_OUTLETS })
    }

    const drill = DRILL_DATA_BY_OUTLET[outlet] || DRILL_DATA_BY_OUTLET.Bandra
    if (parsed.pathname === '/sales/filtered-trends') return makeResponse(drill.trends)
    if (parsed.pathname === '/sales/filtered-categories') return makeResponse(drill.categories)
    if (parsed.pathname === '/sales/filtered-items') return makeResponse(drill.items)

    return makeResponse({ detail: `Unhandled ${parsed.pathname}` }, 404)
  })
}

describe('OutletsPage', () => {
  let fetchMock

  beforeEach(() => {
    fetchMock = createOutletsFetchMock()
    globalThis.fetch = fetchMock
  })

  it('renders leaderboard first without duplicate overview KPI cards, sorts rankings, and defaults drill-down to top outlet', async () => {
    render(
      <OutletsPage
        availableOutlets={['Bandra', 'Indiranagar', 'Koregaon Park']}
        dateBoundsReady
        dateRangeLabel="2026-10-01 to 2026-11-30"
      />
    )

    // Loading state appears immediately
    expect(screen.getByText(/Loading outlet leaderboard/i)).toBeInTheDocument()

    // Leaderboard is the first major section (no duplicate Overview KPI row)
    const leaderboardSection = await screen.findByRole('region', {
      name: /Outlet Performance Leaderboard/i,
    })
    expect(screen.queryByRole('region', { name: /Outlet Overview/i })).not.toBeInTheDocument()
    const spreadChip = within(leaderboardSection).getByLabelText(/Leader to lowest revenue spread/i)
    expect(spreadChip).toHaveTextContent('₹12,000')
    expect(spreadChip).toHaveTextContent('2.50×')
    expect(screen.getByText('3 locations ranked')).toBeInTheDocument()

    // Verify rankings table order: Bandra (#1), Koregaon Park (#2), Indiranagar (#3)
    const rankingTable = leaderboardSection.querySelector('table')
    const rows = within(rankingTable).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    expect(within(rows[0]).getByText('Bandra')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Koregaon Park')).toBeInTheDocument()
    expect(within(rows[2]).getByText('Indiranagar')).toBeInTheDocument()
    // Inline proportional bars scaled to top outlet revenue (20k / 12k / 8k -> 100% / 60% / 40%)
    const barFills = rankingTable.querySelectorAll('.outlets-bar-fill')
    expect(barFills).toHaveLength(3)
    expect(barFills[0]).toHaveStyle({ width: '100%' })
    expect(barFills[1]).toHaveStyle({ width: '60%' })
    expect(barFills[2]).toHaveStyle({ width: '40%' })

    // Verify default drill-down loads Bandra's top item
    await waitFor(() => {
      expect(screen.getByText('Cold Brew')).toBeInTheDocument()
    })
    expect(screen.getByRole('heading', { name: /Outlet Drill-Down: Bandra — Mumbai/i })).toBeInTheDocument()
  })

  it('switches drill-down when clicking another outlet row in the ranked table', async () => {
    render(
      <OutletsPage
        availableOutlets={['Bandra', 'Indiranagar', 'Koregaon Park']}
        dateBoundsReady
      />
    )

    await waitFor(() => {
      expect(screen.getByText('Cold Brew')).toBeInTheDocument()
    })

    // Click Koregaon Park row button
    fireEvent.click(screen.getByRole('button', { name: /Koregaon Park/i }))

    await waitFor(() => {
      expect(screen.getByText('Matcha Latte')).toBeInTheDocument()
    })
    expect(
      screen.getByRole('heading', { name: /Outlet Drill-Down: Koregaon Park — Pune/i })
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Koregaon Park/i })).toHaveAttribute('aria-pressed', 'true')
  })

  it('computes Outlet A vs B differences, percentage diffs, and handles selecting the same outlet twice', async () => {
    render(
      <OutletsPage
        availableOutlets={['Bandra', 'Indiranagar', 'Koregaon Park']}
        dateBoundsReady
      />
    )

    const compareSection = await screen.findByRole('region', { name: /Head-to-Head Comparison/i })
    const outletASelect = within(compareSection).getByLabelText('Outlet A')
    const outletBSelect = within(compareSection).getByLabelText('Outlet B')

    // Default comparison is #1 Bandra vs #2 Koregaon Park
    expect(outletASelect).toHaveValue('Bandra')
    expect(outletBSelect).toHaveValue('Koregaon Park')

    const compareTable = compareSection.querySelector('table')
    const compareRows = within(compareTable).getAllByRole('row').slice(1)
    // Visual duel bars are rendered for all 4 metrics
    expect(compareTable.querySelectorAll('.outlets-duel-track')).toHaveLength(4)
    // Total Revenue: 20,000 - 12,000 = +₹8,000 (+66.7%)
    expect(within(compareRows[0]).getByText('+₹8,000')).toBeInTheDocument()
    expect(within(compareRows[0]).getByText('+66.7%')).toBeInTheDocument()
    // Units Sold: 100 - 80 = +20 (+25.0%)
    expect(within(compareRows[1]).getByText('+20')).toBeInTheDocument()
    expect(within(compareRows[1]).getByText('+25.0%')).toBeInTheDocument()
    // Revenue Share: 50.0% - 30.0% = +20.0 pp (+66.7% relative vs 30.0%)
    expect(within(compareRows[2]).getByText('+20.0 pp')).toBeInTheDocument()
    expect(within(compareRows[2]).getByText('+66.7%')).toBeInTheDocument()
    // Avg Selling Price: 200 - 150 = +₹50 (+33.3%)
    expect(within(compareRows[3]).getByText('+₹50')).toBeInTheDocument()
    expect(within(compareRows[3]).getByText('+33.3%')).toBeInTheDocument()

    // Select Indiranagar as Outlet A (8k vs 12k => −₹4,000, −33.3%)
    fireEvent.change(outletASelect, { target: { value: 'Indiranagar' } })
    expect(within(compareRows[0]).getByText('−₹4,000')).toBeInTheDocument()
    expect(within(compareRows[0]).getByText('−33.3%')).toBeInTheDocument()

    // Select the same outlet for both A and B
    fireEvent.change(outletBSelect, { target: { value: 'Indiranagar' } })
    expect(
      within(compareSection).getByText(/Choose two different outlets to inspect performance differences/i)
    ).toBeInTheDocument()
    expect(within(compareTable).getAllByText('0.0%').length).toBeGreaterThanOrEqual(3)
    expect(within(compareTable).getByText('0.0 pp')).toBeInTheDocument()
  })

  it('renders empty state cleanly when no outlet sales exist', async () => {
    globalThis.fetch = vi.fn(async () => makeResponse({ outlets: [] }))

    render(<OutletsPage dateBoundsReady />)

    await waitFor(() => {
      expect(screen.getByText(/No outlet sales found for this period/i)).toBeInTheDocument()
    })
  })

  it('shows error state on all-outlets failure and recovers on Retry', async () => {
    let failOutlets = true
    globalThis.fetch = vi.fn(async (url) => {
      const parsed = new URL(url)
      if (parsed.pathname === '/sales/filtered-outlets' && failOutlets) {
        return makeResponse({ detail: 'Outlets endpoint unavailable.' }, 500)
      }
      return fetchMock(url)
    })

    render(<OutletsPage dateBoundsReady />)

    await waitFor(() => {
      expect(screen.getByText(/Unable to load outlet data/i)).toBeInTheDocument()
    })
    expect(screen.getByText('Outlets endpoint unavailable.')).toBeInTheDocument()

    failOutlets = false
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    await waitFor(() => {
      const leaderboard = screen.getByRole('region', { name: /Outlet Performance Leaderboard/i })
      expect(within(leaderboard).getByText('₹20,000')).toBeInTheDocument()
    })
  })

  it('handles partial drill-down failure and recovers on Retry', async () => {
    let failTrends = true
    globalThis.fetch = vi.fn(async (url) => {
      const parsed = new URL(url)
      if (parsed.pathname === '/sales/filtered-trends' && failTrends) {
        return makeResponse({ detail: 'Trends failed.' }, 500)
      }
      return fetchMock(url)
    })

    render(<OutletsPage dateBoundsReady />)

    await waitFor(() => {
      expect(
        screen.getByText(/Some details for Bandra could not be loaded/i)
      ).toBeInTheDocument()
    })
    expect(screen.getByText(/Failed sections: Revenue Trend/i)).toBeInTheDocument()
    // Other drill-down sections still render
    expect(screen.getByText('Cold Brew')).toBeInTheDocument()

    failTrends = false
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    await waitFor(() => {
      expect(screen.queryByText(/Failed sections: Revenue Trend/i)).not.toBeInTheDocument()
    })
  })

  it('propagates filter changes and keeps all-outlet fetch unfiltered by global selectedOutlet', async () => {
    const onDateRangeChange = vi.fn()
    const onOutletChange = vi.fn()
    const onResetFilters = vi.fn()

    render(
      <OutletsPage
        dateRange="30d"
        onDateRangeChange={onDateRangeChange}
        selectedOutlet="Indiranagar"
        onOutletChange={onOutletChange}
        availableOutlets={['Bandra', 'Indiranagar', 'Koregaon Park']}
        dateBoundsReady
        onResetFilters={onResetFilters}
        startDate="2026-11-01"
        endDate="2026-11-30"
        trendPeriod="daily"
        dateRangeLabel="2026-11-01 to 2026-11-30"
        outletLabel="Indiranagar"
      />
    )

    await waitFor(() => {
      expect(screen.getByText('Flat White')).toBeInTheDocument()
    })

    // All-outlets request MUST include start/end date but NOT outlet=Indiranagar
    const outletsCalls = fetchMock.mock.calls
      .map(([u]) => new URL(u))
      .filter((u) => u.pathname === '/sales/filtered-outlets')
    expect(outletsCalls.length).toBeGreaterThan(0)
    expect(outletsCalls[0].searchParams.get('start_date')).toBe('2026-11-01')
    expect(outletsCalls[0].searchParams.get('end_date')).toBe('2026-11-30')
    expect(outletsCalls[0].searchParams.get('outlet')).toBeNull()

    // Drill-down request MUST include outlet=Indiranagar and period=daily
    const trendCalls = fetchMock.mock.calls
      .map(([u]) => new URL(u))
      .filter((u) => u.pathname === '/sales/filtered-trends')
    expect(trendCalls[0].searchParams.get('outlet')).toBe('Indiranagar')
    expect(trendCalls[0].searchParams.get('period')).toBe('daily')

    // Callbacks fire cleanly when user changes controls
    fireEvent.change(screen.getByLabelText('Date range'), { target: { value: '90d' } })
    expect(onDateRangeChange).toHaveBeenCalledWith('90d')

    fireEvent.change(screen.getByLabelText('Focused outlet'), { target: { value: 'Bandra' } })
    expect(onOutletChange).toHaveBeenCalledWith('Bandra')

    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }))
    expect(onResetFilters).toHaveBeenCalledTimes(1)
  })

  it('ignores stale responses when date range or focused outlet changes rapidly', async () => {
    let resolveSlowOutlets
    let resolveSlowDrill

    const updatedOutlets = [
      { outlet: 'Bandra', city: 'Mumbai', units_sold: 20, total_revenue: 4000, revenue_share: 100, average_selling_price: 200 },
    ]

    globalThis.fetch = vi.fn(async (url) => {
      const parsed = new URL(url)
      const startDate = parsed.searchParams.get('start_date')
      const outlet = parsed.searchParams.get('outlet')

      if (parsed.pathname === '/sales/filtered-outlets') {
        if (startDate === '2026-01-01') {
          return new Promise((resolve) => {
            resolveSlowOutlets = () => resolve(makeResponse({ outlets: UNSORTED_OUTLETS }))
          })
        }
        return makeResponse({ outlets: updatedOutlets })
      }

      if (parsed.pathname === '/sales/filtered-items' && outlet === 'Koregaon Park') {
        return new Promise((resolve) => {
          resolveSlowDrill = () =>
            resolve(makeResponse(DRILL_DATA_BY_OUTLET['Koregaon Park'].items))
        })
      }

      return fetchMock(url)
    })

    const { rerender } = render(
      <OutletsPage
        startDate="2026-01-01"
        endDate="2026-11-30"
        dateBoundsReady
      />
    )

    // Immediately change date range before the first request finishes
    rerender(
      <OutletsPage
        startDate="2026-11-01"
        endDate="2026-11-30"
        dateBoundsReady
      />
    )

    await waitFor(() => {
      const leaderboard = screen.getByRole('region', { name: /Outlet Performance Leaderboard/i })
      expect(within(leaderboard).getByText('₹4,000')).toBeInTheDocument()
    })

    // Resolve the stale all-outlets response; UI must keep ₹4,000
    resolveSlowOutlets()
    await waitFor(() => {
      const leaderboard = screen.getByRole('region', { name: /Outlet Performance Leaderboard/i })
      expect(within(leaderboard).getByText('₹4,000')).toBeInTheDocument()
    })
    expect(screen.queryByText('₹20,000')).not.toBeInTheDocument()

    // Now test stale drill-down protection with full outlet list
    globalThis.fetch = vi.fn(async (url) => {
      const parsed = new URL(url)
      const outlet = parsed.searchParams.get('outlet')
      if (parsed.pathname === '/sales/filtered-items' && outlet === 'Koregaon Park') {
        return new Promise((resolve) => {
          resolveSlowDrill = () =>
            resolve(makeResponse(DRILL_DATA_BY_OUTLET['Koregaon Park'].items))
        })
      }
      return fetchMock(url)
    })

    rerender(
      <OutletsPage
        startDate="2026-10-01"
        endDate="2026-11-30"
        dateBoundsReady
      />
    )

    await waitFor(() => {
      expect(screen.getByText('Cold Brew')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Koregaon Park/i }))
    fireEvent.click(screen.getByRole('button', { name: /Indiranagar/i }))

    await waitFor(() => {
      expect(screen.getByText('Flat White')).toBeInTheDocument()
    })

    // Resolve stale Koregaon Park drill-down; Indiranagar's Flat White must remain
    resolveSlowDrill()
    await waitFor(() => {
      expect(screen.getByText('Flat White')).toBeInTheDocument()
    })
    expect(screen.queryByText('Matcha Latte')).not.toBeInTheDocument()
  })
})
