/*
 * Central API service for the CaféIQ frontend.
 * All backend HTTP requests go through this module using native fetch().
 *
 * Security note: Never put API keys (such as GEMINI_API_KEY) in frontend code.
 * Only the public backend base URL belongs in VITE_API_BASE_URL.
 */

const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'

function getApiBaseUrl() {
  const raw = import.meta.env?.VITE_API_BASE_URL
  const trimmed = typeof raw === 'string' ? raw.trim() : ''
  return (trimmed || DEFAULT_API_BASE_URL).replace(/\/+$/, '')
}

export const API_BASE_URL = getApiBaseUrl()

// Builds a URL query string, omitting undefined, null, or blank values.
function buildQueryString(params = {}) {
  const searchParams = new URLSearchParams()

  for (const [key, value] of Object.entries(params || {})) {
    if (value === undefined || value === null) continue
    const stringValue = String(value).trim()
    if (stringValue === '') continue
    searchParams.append(key, stringValue)
  }

  const query = searchParams.toString()
  return query ? `?${query}` : ''
}

// Extracts a readable error message from FastAPI JSON error responses.
async function extractErrorMessage(response) {
  const fallback = `Request failed (${response.status}${response.statusText ? ` ${response.statusText}` : ''}).`

  let text
  try {
    text = await response.text()
  } catch {
    return fallback
  }

  if (!text) return fallback

  try {
    const data = JSON.parse(text)
    if (typeof data?.detail === 'string' && data.detail.trim()) {
      return data.detail
    }
    if (Array.isArray(data?.detail) && data.detail.length > 0) {
      const messages = data.detail
        .map((item) => item?.msg)
        .filter((msg) => typeof msg === 'string' && msg.trim())
      if (messages.length > 0) {
        return messages.join(' ')
      }
    }
  } catch {
    // Response body was not JSON; use the HTTP status fallback.
  }

  return fallback
}

// Parses a successful response body as JSON without throwing raw syntax errors.
async function parseJsonSafely(response) {
  const text = await response.text()
  if (!text.trim()) {
    return null
  }

  try {
    return JSON.parse(text)
  } catch {
    throw new Error('The server returned an invalid JSON response.')
  }
}

// Reusable fetch wrapper shared by every CaféIQ API function.
async function request(path, options = {}) {
  const { headers, body, ...rest } = options
  const url = `${API_BASE_URL}${path}`

  let response
  try {
    response = await fetch(url, {
      ...rest,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new Error(
      'Unable to reach the CaféIQ backend API. Please make sure the backend server is running.'
    )
  }

  if (!response.ok) {
    const message = await extractErrorMessage(response)
    const error = new Error(message)
    error.status = response.status
    throw error
  }

  return parseJsonSafely(response)
}

// --- Core & unfiltered analytics endpoints ---

export function getHealth() {
  return request('/health')
}

export function getSalesSummary() {
  return request('/sales/summary')
}

export function getSalesKpis() {
  return request('/sales/kpis')
}

export function getSalesTrends(period = 'monthly') {
  const query = buildQueryString({ period })
  return request(`/sales/trends${query}`)
}

export function getSalesItems() {
  return request('/sales/items')
}

export function getSalesCategories() {
  return request('/sales/categories')
}

export function getSalesOutlets() {
  return request('/sales/outlets')
}

// --- Filtered analytics endpoints ---

export function getFilteredSalesSummary(filters = {}) {
  const query = buildQueryString(filters)
  return request(`/sales/filtered-summary${query}`)
}

export function getFilteredSalesItems(filters = {}) {
  const query = buildQueryString(filters)
  return request(`/sales/filtered-items${query}`)
}

export function getFilteredSalesCategories(filters = {}) {
  const query = buildQueryString(filters)
  return request(`/sales/filtered-categories${query}`)
}

export function getFilteredSalesOutlets(filters = {}) {
  const query = buildQueryString(filters)
  return request(`/sales/filtered-outlets${query}`)
}

export function getFilteredSalesTrends(filters = {}) {
  const query = buildQueryString(filters)
  return request(`/sales/filtered-trends${query}`)
}

// --- AI assistant endpoint ---

export function askAgent(prompt) {
  const trimmedPrompt = typeof prompt === 'string' ? prompt.trim() : ''
  if (!trimmedPrompt) {
    return Promise.reject(new Error('Please enter a question before sending.'))
  }

  return request('/agent/ask', {
    method: 'POST',
    body: { prompt: trimmedPrompt },
  })
}
