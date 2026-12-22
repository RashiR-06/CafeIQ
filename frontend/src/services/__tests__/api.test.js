import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../api'

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('services/api.js', () => {
  let fetchMock

  beforeEach(() => {
    fetchMock = vi.fn(async () => jsonResponse({ ok: true }))
    globalThis.fetch = fetchMock
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('defaults API_BASE_URL to http://127.0.0.1:8000', () => {
    expect(api.API_BASE_URL).toBe('http://127.0.0.1:8000')
  })

  it('calls all unfiltered and filtered API endpoints with expected paths and query params', async () => {
    await api.getHealth()
    await api.getSalesSummary()
    await api.getSalesKpis()
    await api.getSalesTrends()
    await api.getSalesTrends('daily')
    await api.getSalesItems()
    await api.getSalesCategories()
    await api.getSalesOutlets()
    await api.getFilteredSalesSummary({
      outlet: '  Bandra  ',
      city: '',
      category: undefined,
      start_date: null,
      end_date: '   ',
    })
    await api.getFilteredSalesItems({ category: 'Coffee' })
    await api.getFilteredSalesCategories({})
    await api.getFilteredSalesOutlets({ start_date: '2026-11-01', end_date: '2026-11-30' })
    await api.getFilteredSalesTrends({ outlet: 'Bandra', period: 'daily' })
    await api.askAgent('  Top outlet?  ')

    const calledUrls = fetchMock.mock.calls.map(([url]) => url)
    expect(calledUrls).toEqual([
      'http://127.0.0.1:8000/health',
      'http://127.0.0.1:8000/sales/summary',
      'http://127.0.0.1:8000/sales/kpis',
      'http://127.0.0.1:8000/sales/trends?period=monthly',
      'http://127.0.0.1:8000/sales/trends?period=daily',
      'http://127.0.0.1:8000/sales/items',
      'http://127.0.0.1:8000/sales/categories',
      'http://127.0.0.1:8000/sales/outlets',
      'http://127.0.0.1:8000/sales/filtered-summary?outlet=Bandra',
      'http://127.0.0.1:8000/sales/filtered-items?category=Coffee',
      'http://127.0.0.1:8000/sales/filtered-categories',
      'http://127.0.0.1:8000/sales/filtered-outlets?start_date=2026-11-01&end_date=2026-11-30',
      'http://127.0.0.1:8000/sales/filtered-trends?outlet=Bandra&period=daily',
      'http://127.0.0.1:8000/agent/ask',
    ])

    const [, askOptions] = fetchMock.mock.calls[13]
    expect(askOptions.method).toBe('POST')
    expect(askOptions.body).toBe(JSON.stringify({ prompt: 'Top outlet?' }))
    expect(askOptions.headers['Content-Type']).toBe('application/json')
  })

  it('rejects empty or whitespace-only prompts client-side without calling fetch', async () => {
    await expect(api.askAgent('   ')).rejects.toThrow('Please enter a question before sending.')
    await expect(api.askAgent('')).rejects.toThrow('Please enter a question before sending.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('handles HTTP 422 string and Pydantic array error details', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ detail: 'start_date cannot be later than end_date.' }, 422)
    )
    await expect(api.getFilteredSalesSummary({})).rejects.toMatchObject({
      status: 422,
      message: 'start_date cannot be later than end_date.',
    })

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ detail: [{ msg: 'Invalid date' }, { msg: 'Field required' }] }, 422)
    )
    await expect(api.getFilteredSalesSummary({})).rejects.toMatchObject({
      status: 422,
      message: 'Invalid date Field required',
    })
  })

  it('handles HTTP 503 responses gracefully', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ detail: 'AI assistant is temporarily unavailable.' }, 503)
    )
    await expect(api.askAgent('Summarise sales')).rejects.toMatchObject({
      status: 503,
      message: 'AI assistant is temporarily unavailable.',
    })
  })

  it('handles network failures and invalid JSON responses', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(api.getHealth()).rejects.toThrow('Unable to reach the CaféIQ backend API.')

    fetchMock.mockResolvedValueOnce(new Response('not-json', { status: 200 }))
    await expect(api.getHealth()).rejects.toThrow('The server returned an invalid JSON response.')
  })

  it('returns null for empty successful bodies', async () => {
    fetchMock.mockResolvedValueOnce(new Response('   ', { status: 200 }))
    await expect(api.getHealth()).resolves.toBeNull()
  })
})
