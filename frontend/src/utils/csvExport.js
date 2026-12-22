/*
 * Reusable RFC 4180 CSV export utilities for CaféIQ Reports.
 * Zero external dependencies; safe for Excel/Sheets against formula injection.
 */

const FORMULA_PREFIX_PATTERN = /^[=+\-@\t\r]/

// Escapes a single cell value according to RFC 4180 and neutralizes string formula prefixes.
export function escapeCsvCell(value) {
  if (value === null || value === undefined) return ''

  let text
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return ''
    text = String(value)
  } else {
    text = String(value)
    // Prefix potentially executable spreadsheet formula strings with a single quote.
    if (FORMULA_PREFIX_PATTERN.test(text)) {
      text = `'${text}`
    }
  }

  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`
  }

  return text
}

// Builds an RFC 4180 CSV string using CRLF line endings.
export function buildCsvFromRows(headers = [], rows = []) {
  const safeHeaders = Array.isArray(headers) ? headers : []
  const safeRows = Array.isArray(rows) ? rows : []
  const lines = [safeHeaders.map(escapeCsvCell).join(',')]

  for (const row of safeRows) {
    const cells = Array.isArray(row) ? row : []
    lines.push(cells.map(escapeCsvCell).join(','))
  }

  return lines.join('\r\n')
}

function slugify(value, fallback) {
  if (typeof value !== 'string') return fallback
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || fallback
}

// Generates a descriptive CSV filename reflecting active outlet and date filters.
export function buildReportFilename(section = 'report', filters = {}) {
  const safeSection = slugify(section, 'report')
  const outletSlug =
    filters?.outlet && filters.outlet !== 'all'
      ? slugify(filters.outlet, 'outlet')
      : 'all-outlets'

  let dateSlug = 'all-time'
  if (filters?.start_date && filters?.end_date) {
    dateSlug = `${slugify(filters.start_date, 'start')}-to-${slugify(filters.end_date, 'end')}`
  } else if (filters?.start_date) {
    dateSlug = `from-${slugify(filters.start_date, 'start')}`
  } else if (filters?.end_date) {
    dateSlug = `until-${slugify(filters.end_date, 'end')}`
  }

  return `cafeiq-${safeSection}-${outletSlug}-${dateSlug}.csv`
}

// --- Section CSV builders ---

export function buildSummaryCsv(summary = null, meta = {}) {
  const headers = ['Metric', 'Value']
  const rows = [
    ['Outlet Filter', meta.outletLabel || 'All Outlets'],
    ['Date Range', meta.dateRangeLabel || 'All Time'],
    ['Currency', 'INR'],
    ['Total Records', summary?.total_records ?? 0],
    ['Total Revenue (INR)', summary?.total_revenue ?? 0],
    ['Total Units Sold', summary?.total_units_sold ?? 0],
    ['Average Revenue per Record (INR)', summary?.average_revenue_per_record ?? 0],
  ]

  const totalUnits = Number.isFinite(summary?.total_units_sold) ? summary.total_units_sold : 0
  const totalRevenue = Number.isFinite(summary?.total_revenue) ? summary.total_revenue : 0
  const avgItemPrice = totalUnits > 0 ? Math.round((totalRevenue / totalUnits) * 100) / 100 : 0
  rows.push(['Average Item Price (INR)', avgItemPrice])

  return buildCsvFromRows(headers, rows)
}

export function buildCategoriesCsv(categories = []) {
  const headers = [
    'Category',
    'Units Sold',
    'Total Revenue (INR)',
    'Revenue Share (%)',
    'Average Selling Price (INR)',
  ]
  const rows = (Array.isArray(categories) ? categories : []).map((entry) => [
    entry?.category ?? '',
    entry?.units_sold ?? 0,
    entry?.total_revenue ?? 0,
    entry?.revenue_share ?? 0,
    entry?.average_selling_price ?? 0,
  ])
  return buildCsvFromRows(headers, rows)
}

export function buildOutletsCsv(outlets = []) {
  const headers = [
    'Outlet',
    'City',
    'Units Sold',
    'Total Revenue (INR)',
    'Revenue Share (%)',
    'Average Selling Price (INR)',
  ]
  const rows = (Array.isArray(outlets) ? outlets : []).map((entry) => [
    entry?.outlet ?? '',
    entry?.city ?? '',
    entry?.units_sold ?? 0,
    entry?.total_revenue ?? 0,
    entry?.revenue_share ?? 0,
    entry?.average_selling_price ?? 0,
  ])
  return buildCsvFromRows(headers, rows)
}

export function buildProductsCsv(items = []) {
  const headers = [
    'Item',
    'Category',
    'Units Sold',
    'Total Revenue (INR)',
    'Revenue Share (%)',
    'Average Selling Price (INR)',
  ]
  const rows = (Array.isArray(items) ? items : []).map((entry) => [
    entry?.item ?? '',
    entry?.category ?? '',
    entry?.units_sold ?? 0,
    entry?.total_revenue ?? 0,
    entry?.revenue_share ?? 0,
    entry?.average_selling_price ?? 0,
  ])
  return buildCsvFromRows(headers, rows)
}

export function buildTrendsCsv(trends = [], period = 'monthly') {
  const headers = [
    period === 'daily' ? 'Date' : 'Month',
    'Units Sold',
    'Total Revenue (INR)',
  ]
  const rows = (Array.isArray(trends) ? trends : []).map((entry) => [
    entry?.date ?? '',
    entry?.units_sold ?? 0,
    entry?.total_revenue ?? 0,
  ])
  return buildCsvFromRows(headers, rows)
}

export function buildCombinedReportCsv({
  summary = null,
  categories = [],
  outlets = [],
  items = [],
  trends = [],
  trendPeriod = 'monthly',
  outletLabel = 'All Outlets',
  dateRangeLabel = 'All Time',
} = {}) {
  const sections = [
    `Sales Summary\r\n${buildSummaryCsv(summary, { outletLabel, dateRangeLabel })}`,
    `Category Performance\r\n${buildCategoriesCsv(categories)}`,
    `Outlet Performance\r\n${buildOutletsCsv(outlets)}`,
    `Top Products\r\n${buildProductsCsv(items)}`,
    `Sales Trends (${trendPeriod})\r\n${buildTrendsCsv(trends, trendPeriod)}`,
  ]
  return sections.join('\r\n\r\n')
}

// Triggers a browser download using Blob and URL.createObjectURL (UTF-8 BOM for Excel).
export function downloadCsv(csvContent, filename = 'cafeiq-report.csv') {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    throw new Error('CSV download is only supported in a browser environment.')
  }

  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' })
  const objectUrl = URL.createObjectURL(blob)

  const link = document.createElement('a')
  link.href = objectUrl
  link.setAttribute('download', filename)
  link.style.display = 'none'

  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  // Revoke object URL after click so browser memory is released cleanly.
  URL.revokeObjectURL(objectUrl)
}
