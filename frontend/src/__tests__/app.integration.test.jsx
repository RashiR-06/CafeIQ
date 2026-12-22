import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'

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

const SUMMARY_ALL = {
  total_records: 8,
  total_revenue: 14870,
  total_units_sold: 89,
  average_revenue_per_record: 1858.75,
  earliest_date: '2026-10-15',
  latest_date: '2026-11-30',
  outlets: ['Bandra', 'Indiranagar', 'Koregaon Park'],
}

const BANDRA_SUMMARY = {
  filters_applied: { outlet: 'Bandra' },
  total_records: 4,
  total_revenue: 8300,
  total_units_sold: 58,
  average_revenue_per_record: 2075,
}

const CATEGORIES_ALL = {
  categories: [
    { category: 'Coffee', units_sold: 50, total_revenue: 10160, revenue_share: 68.33, average_selling_price: 203.2 },
    { category: 'Tea', units_sold: 30, total_revenue: 2700, revenue_share: 18.16, average_selling_price: 90 },
  ],
}

const OUTLETS_ALL = {
  outlets: [
    { outlet: 'Bandra', city: 'Mumbai', units_sold: 58, total_revenue: 8300, revenue_share: 55.82, average_selling_price: 143.1 },
    { outlet: 'Koregaon Park', city: 'Pune', units_sold: 19, total_revenue: 3930, revenue_share: 26.43, average_selling_price: 206.84 },
  ],
}

const OUTLETS_BANDRA = {
  outlets: [
    { outlet: 'Bandra', city: 'Mumbai', units_sold: 58, total_revenue: 8300, revenue_share: 100, average_selling_price: 143.1 },
  ],
}

const ITEMS_ALL = {
  items: [
    { item: 'Cappuccino', category: 'Coffee', units_sold: 28, total_revenue: 5600, revenue_share: 37.66, average_selling_price: 200 },
    { item: 'Masala Chai', category: 'Tea', units_sold: 30, total_revenue: 2700, revenue_share: 18.16, average_selling_price: 90 },
  ],
}

const TRENDS_MONTHLY = {
  period: 'monthly',
  trends: [
    { date: '2026-10', units_sold: 15, total_revenue: 2750 },
    { date: '2026-11', units_sold: 74, total_revenue: 12120 },
  ],
}

function makeResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function createStandardFetchMock() {
  return vi.fn(async (url, opts) => {
    const parsed = new URL(url)
    const outlet = parsed.searchParams.get('outlet')

    if (parsed.pathname === '/sales/summary') return makeResponse(SUMMARY_ALL)
    if (parsed.pathname === '/sales/filtered-summary') {
      return makeResponse(outlet === 'Bandra' ? BANDRA_SUMMARY : SUMMARY_ALL)
    }
    if (parsed.pathname === '/sales/filtered-categories') return makeResponse(CATEGORIES_ALL)
    if (parsed.pathname === '/sales/filtered-outlets') {
      return makeResponse(outlet === 'Bandra' ? OUTLETS_BANDRA : OUTLETS_ALL)
    }
    if (parsed.pathname === '/sales/filtered-items') return makeResponse(ITEMS_ALL)
    if (parsed.pathname === '/sales/filtered-trends') return makeResponse(TRENDS_MONTHLY)
    if (parsed.pathname === '/agent/ask' && opts?.method === 'POST') {
      const payload = JSON.parse(opts.body)
      return makeResponse({ answer: `Answer for: ${payload.prompt}` })
    }

    return makeResponse({ detail: `Unhandled ${parsed.pathname}` }, 404)
  })
}

describe('CaféIQ App Integration Journeys', () => {
  let fetchMock

  beforeEach(() => {
    fetchMock = createStandardFetchMock()
    globalThis.fetch = fetchMock
  })

  it('renders live Overview dashboard, filters data, persists filters across navigation, and resets', async () => {
    render(<App />)

    // Loading state appears first
    expect(screen.getByText(/Loading CaféIQ dashboard/i)).toBeInTheDocument()

    // Live KPI figures appear after load
    await waitFor(() => {
      expect(screen.getByText('₹14,870')).toBeInTheDocument()
    })
    expect(screen.getByText('Cappuccino')).toBeInTheDocument()

    // Change Outlet filter to Bandra
    const outletSelect = screen.getByLabelText('Outlet')
    fireEvent.change(outletSelect, { target: { value: 'Bandra' } })
    await waitFor(() => {
      expect(screen.getAllByText('₹8,300').length).toBeGreaterThan(0)
    })

    // Navigate Overview -> Reports & Insights (filter persists)
    fireEvent.click(screen.getByRole('button', { name: /Reports & Insights/i }))
    expect(screen.getByRole('heading', { name: /Reports & Insights/i })).toBeInTheDocument()
    expect(screen.getByLabelText('Outlet')).toHaveValue('Bandra')

    // All 6 CSV export buttons are enabled and trigger download
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report')
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    for (const label of [
      'Export Full Report CSV',
      'Export Summary CSV',
      'Export Trends CSV',
      'Export Categories CSV',
      'Export Outlets CSV',
      'Export Products CSV',
    ]) {
      const btn = screen.getByRole('button', { name: label })
      expect(btn).toBeEnabled()
      fireEvent.click(btn)
    }
    expect(createUrl).toHaveBeenCalledTimes(6)
    expect(clickSpy).toHaveBeenCalledTimes(6)
    expect(revokeUrl).toHaveBeenCalledTimes(6)

    // Navigate Reports -> AI Assistant -> Overview (filter still persists)
    fireEvent.click(screen.getByRole('button', { name: /AI Assistant/i }))
    expect(screen.getByRole('heading', { name: /AI Assistant/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Overview/i }))
    expect(screen.getByLabelText('Outlet')).toHaveValue('Bandra')

    // Reset filters restores All Time + All Outlets
    fireEvent.click(screen.getByRole('button', { name: /Reset filters/i }))
    await waitFor(() => {
      expect(screen.getByText('₹14,870')).toBeInTheDocument()
    })
    expect(screen.getByLabelText('Outlet')).toHaveValue('all')
    expect(screen.getByLabelText('Date range')).toHaveValue('all')
  })

  it('shows error banner on API failure and recovers on Retry', async () => {
    let shouldFail = true
    globalThis.fetch = vi.fn(async (url, opts) => {
      if (shouldFail) throw new TypeError('Failed to fetch')
      return fetchMock(url, opts)
    })

    render(<App />)
    await waitFor(() => {
      expect(screen.getByText(/Unable to load dashboard data/i)).toBeInTheDocument()
    })

    shouldFail = false
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => {
      expect(screen.getByText('₹14,870')).toBeInTheDocument()
    })
  })

  it('supports AI Assistant Enter vs Shift+Enter, duplicate prevention, error retry, and session persistence', async () => {
    let rejectNextAsk = false
    let resolveDelayedAsk = null
    let askCallCount = 0

    globalThis.fetch = vi.fn(async (url, opts) => {
      const parsed = new URL(url)
      if (parsed.pathname === '/agent/ask') {
        askCallCount += 1
        if (rejectNextAsk) {
          return makeResponse({ detail: 'Service temporarily down.' }, 503)
        }
        if (resolveDelayedAsk) {
          return await resolveDelayedAsk
        }
        const payload = JSON.parse(opts.body)
        return makeResponse({ answer: `Reply: ${payload.prompt}` })
      }
      return fetchMock(url, opts)
    })

    render(<App />)
    await waitFor(() => {
      expect(screen.getByText('₹14,870')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /AI Assistant/i }))
    const textarea = screen.getByPlaceholderText(/Ask about revenue/i)
    const sendBtn = screen.getByRole('button', { name: 'Send' })

    // Empty submission prevented
    expect(sendBtn).toBeDisabled()
    fireEvent.change(textarea, { target: { value: '   ' } })
    expect(sendBtn).toBeDisabled()

    // Shift+Enter does NOT submit
    fireEvent.change(textarea, { target: { value: 'Line 1' } })
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: true })
    expect(askCallCount).toBe(0)

    // Enter submits & blocks duplicate submission while waiting
    let finishFetch
    resolveDelayedAsk = new Promise((resolve) => {
      finishFetch = resolve
    })
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false })
    expect(screen.getByText(/Analysing your sales data/i)).toBeInTheDocument()
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false })
    expect(askCallCount).toBe(1)

    finishFetch(makeResponse({ answer: 'Top item is Cappuccino.' }))
    await waitFor(() => {
      expect(screen.getByText('Top item is Cappuccino.')).toBeInTheDocument()
    })
    resolveDelayedAsk = null

    // Failure shows Retry and retries without duplicating user message
    rejectNextAsk = true
    fireEvent.change(textarea, { target: { value: 'Compare outlets' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => {
      expect(screen.getByText('Service temporarily down.')).toBeInTheDocument()
    })
    expect(screen.getAllByText('Compare outlets')).toHaveLength(1)

    rejectNextAsk = false
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => {
      expect(screen.getByText('Reply: Compare outlets')).toBeInTheDocument()
    })
    expect(screen.getAllByText('Compare outlets')).toHaveLength(1)

    // Messages persist when switching Overview -> AI Assistant
    fireEvent.click(screen.getByRole('button', { name: /Overview/i }))
    fireEvent.click(screen.getByRole('button', { name: /AI Assistant/i }))
    expect(screen.getByText('Top item is Cappuccino.')).toBeInTheDocument()
    expect(screen.getByText('Reply: Compare outlets')).toBeInTheDocument()
  })

  it('keeps working sections visible when one Overview endpoint fails (partial failure)', async () => {
    let failItems = true
    globalThis.fetch = vi.fn(async (url, opts) => {
      const parsed = new URL(url)
      if (parsed.pathname === '/sales/filtered-items' && failItems) {
        return makeResponse({ detail: 'Items temporarily unavailable.' }, 500)
      }
      return fetchMock(url, opts)
    })

    render(<App />)
    await waitFor(() => {
      expect(screen.getByText(/Some dashboard sections could not be loaded/i)).toBeInTheDocument()
    })
    expect(screen.getByText(/Failed sections: Top Items/i)).toBeInTheDocument()
    // Other sections still render live data
    expect(screen.getByText('₹14,870')).toBeInTheDocument()

    failItems = false
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => {
      expect(screen.getByText('Cappuccino')).toBeInTheDocument()
    })
  })

  it('ignores stale responses when filters change rapidly', async () => {
    let resolveBandra
    const indiranagarSummary = {
      filters_applied: { outlet: 'Indiranagar' },
      total_records: 1,
      total_revenue: 2640,
      total_units_sold: 12,
      average_revenue_per_record: 2640,
    }
    const indiranagarOutlets = {
      outlets: [
        { outlet: 'Indiranagar', city: 'Bengaluru', units_sold: 12, total_revenue: 2640, revenue_share: 100, average_selling_price: 220 },
      ],
    }

    globalThis.fetch = vi.fn(async (url, opts) => {
      const parsed = new URL(url)
      const outlet = parsed.searchParams.get('outlet')
      if (outlet === 'Bandra' && parsed.pathname === '/sales/filtered-summary') {
        return new Promise((resolve) => {
          resolveBandra = () => resolve(makeResponse(BANDRA_SUMMARY))
        })
      }
      if (outlet === 'Indiranagar' && parsed.pathname === '/sales/filtered-summary') {
        return makeResponse(indiranagarSummary)
      }
      if (outlet === 'Indiranagar' && parsed.pathname === '/sales/filtered-outlets') {
        return makeResponse(indiranagarOutlets)
      }
      return fetchMock(url, opts)
    })

    render(<App />)
    await waitFor(() => {
      expect(screen.getByText('₹14,870')).toBeInTheDocument()
    })

    const outletSelect = screen.getByLabelText('Outlet')
    // Start slow Bandra request, then immediately switch to Indiranagar
    fireEvent.change(outletSelect, { target: { value: 'Bandra' } })
    fireEvent.change(outletSelect, { target: { value: 'Indiranagar' } })

    await waitFor(() => {
      expect(screen.getAllByText('₹2,640').length).toBeGreaterThan(0)
    })

    // Resolve stale Bandra request AFTER Indiranagar already rendered
    resolveBandra()
    await waitFor(() => {
      expect(screen.getAllByText('₹2,640').length).toBeGreaterThan(0)
    })
    expect(screen.queryByText('₹8,300')).not.toBeInTheDocument()
  })

  it('opens Outlets page from sidebar, preserves shared filters across all views, and keeps all-outlet rankings intact', async () => {
    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('₹14,870')).toBeInTheDocument()
    })

    // Set shared filters on Overview
    fireEvent.change(screen.getByLabelText('Date range'), { target: { value: '30d' } })
    fireEvent.change(screen.getByLabelText('Outlet'), { target: { value: 'Bandra' } })
    await waitFor(() => {
      expect(screen.getAllByText('₹8,300').length).toBeGreaterThan(0)
    })

    fetchMock.mockClear()

    // Navigate Overview -> Outlets via sidebar
    fireEvent.click(screen.getByRole('button', { name: /^Outlets$/i }))
    expect(screen.getByRole('heading', { name: 'Outlets', level: 1 })).toBeInTheDocument()
    expect(screen.getByLabelText('Date range')).toHaveValue('30d')
    expect(screen.getByLabelText('Focused outlet')).toHaveValue('Bandra')

    // Rankings and comparison still show ALL outlets even though global filter is Bandra
    const rankingSection = await screen.findByRole('region', { name: /Outlet Performance/i })
    await waitFor(() => {
      expect(within(rankingSection).getByText('Koregaon Park')).toBeInTheDocument()
    })
    expect(within(rankingSection).getByText('Bandra')).toBeInTheDocument()

    // Verify OutletsPage requested /sales/filtered-outlets WITHOUT outlet=Bandra
    const outletsCalls = fetchMock.mock.calls
      .map(([u]) => new URL(u))
      .filter((u) => u.pathname === '/sales/filtered-outlets')
    expect(outletsCalls.length).toBeGreaterThan(0)
    expect(outletsCalls[0].searchParams.get('outlet')).toBeNull()
    expect(outletsCalls[0].searchParams.get('start_date')).toBeTruthy()
    expect(outletsCalls[0].searchParams.get('end_date')).toBeTruthy()

    // Navigate Outlets -> Reports -> AI Assistant -> Outlets -> Overview (filters persist)
    fireEvent.click(screen.getByRole('button', { name: /Reports & Insights/i }))
    expect(screen.getByLabelText('Date range')).toHaveValue('30d')
    expect(screen.getByLabelText('Outlet')).toHaveValue('Bandra')

    fireEvent.click(screen.getByRole('button', { name: /AI Assistant/i }))
    expect(screen.getByRole('heading', { name: /AI Assistant/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^Outlets$/i }))
    expect(screen.getByLabelText('Date range')).toHaveValue('30d')
    expect(screen.getByLabelText('Focused outlet')).toHaveValue('Bandra')

    fireEvent.click(screen.getByRole('button', { name: /Overview/i }))
    expect(screen.getByLabelText('Date range')).toHaveValue('30d')
    expect(screen.getByLabelText('Outlet')).toHaveValue('Bandra')
  })

  it('opens Menu & Items from sidebar using existing data without extra fetches and preserves shared filters across all views', async () => {
    render(<App />)

    await waitFor(() => {
      expect(screen.getByText('₹14,870')).toBeInTheDocument()
    })

    // Set shared filters on Overview
    fireEvent.change(screen.getByLabelText('Date range'), { target: { value: '30d' } })
    fireEvent.change(screen.getByLabelText('Outlet'), { target: { value: 'Bandra' } })
    await waitFor(() => {
      expect(screen.getAllByText('₹8,300').length).toBeGreaterThan(0)
    })

    fetchMock.mockClear()

    // Navigate Overview -> Menu & Items (reuses dashboardData with zero extra API requests)
    fireEvent.click(screen.getByRole('button', { name: /Menu & Items/i }))
    expect(screen.getByRole('heading', { name: 'Menu & Items', level: 1 })).toBeInTheDocument()
    expect(screen.getByLabelText('Date range')).toHaveValue('30d')
    expect(screen.getByLabelText('Outlet')).toHaveValue('Bandra')
    expect(screen.getByText('Cappuccino')).toBeInTheDocument()
    expect(screen.getByText('Showing 2 of 2 items')).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()

    // Navigate Menu & Items -> Reports -> Outlets -> AI Assistant -> Menu & Items -> Overview
    fireEvent.click(screen.getByRole('button', { name: /Reports & Insights/i }))
    expect(screen.getByLabelText('Date range')).toHaveValue('30d')
    expect(screen.getByLabelText('Outlet')).toHaveValue('Bandra')

    fireEvent.click(screen.getByRole('button', { name: /^Outlets$/i }))
    expect(screen.getByLabelText('Date range')).toHaveValue('30d')
    expect(screen.getByLabelText('Focused outlet')).toHaveValue('Bandra')

    fireEvent.click(screen.getByRole('button', { name: /AI Assistant/i }))
    expect(screen.getByRole('heading', { name: /AI Assistant/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Menu & Items/i }))
    expect(screen.getByLabelText('Date range')).toHaveValue('30d')
    expect(screen.getByLabelText('Outlet')).toHaveValue('Bandra')

    fireEvent.click(screen.getByRole('button', { name: /Overview/i }))
    expect(screen.getByLabelText('Date range')).toHaveValue('30d')
    expect(screen.getByLabelText('Outlet')).toHaveValue('Bandra')
  })
})
