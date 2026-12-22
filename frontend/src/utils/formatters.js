// Shared formatting helpers for CaféIQ charts and metrics.

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

const numberFormatter = new Intl.NumberFormat('en-IN')

export function formatINR(value) {
  if (!Number.isFinite(value)) return '—'
  return inrFormatter.format(value)
}

// Compact rupee labels for chart axes (e.g. 18280 -> "₹18.3k", 500 -> "₹500").
export function formatCompactINR(value) {
  if (!Number.isFinite(value)) return ''
  const sign = value < 0 ? '-' : ''
  const abs = Math.abs(value)
  if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(1)}L`
  }
  if (abs >= 1000) {
    const thousands = abs / 1000
    return `${sign}₹${Number.isInteger(thousands) ? thousands : thousands.toFixed(1)}k`
  }
  return `${sign}₹${abs}`
}

export function formatNumber(value) {
  if (!Number.isFinite(value)) return '—'
  return numberFormatter.format(value)
}

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

// Formats "YYYY-MM-DD" without creating a UTC Date that could shift days by timezone.
export function formatShortDate(isoDate) {
  if (typeof isoDate !== 'string') return ''
  const parts = isoDate.split('-')
  if (parts.length !== 3) return isoDate
  const monthIndex = Number(parts[1]) - 1
  const day = Number(parts[2])
  const month = SHORT_MONTHS[monthIndex] ?? parts[1]
  return `${day} ${month}`
}
