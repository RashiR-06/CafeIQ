/*
 * Pure calculation helpers for CaféIQ Reports & Insights.
 * Computes factual comparisons and trend highlights strictly from backend API payloads.
 * Zero React/DOM dependencies and zero hardcoded sales figures.
 */

function toFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function roundTo2(value) {
  return Math.round(value * 100) / 100
}

function sortByMetricDesc(entries, primaryKey, secondaryKey = null) {
  return [...entries].sort((a, b) => {
    const primaryDiff = (toFiniteNumber(b?.[primaryKey]) ?? -Infinity) - (toFiniteNumber(a?.[primaryKey]) ?? -Infinity)
    if (primaryDiff !== 0) return primaryDiff
    if (secondaryKey) {
      return (toFiniteNumber(b?.[secondaryKey]) ?? -Infinity) - (toFiniteNumber(a?.[secondaryKey]) ?? -Infinity)
    }
    return 0
  })
}

// --- Category insight ---

export function findTopCategory(categories = []) {
  if (!Array.isArray(categories)) return null
  const valid = categories.filter((c) => c && typeof c.category === 'string' && toFiniteNumber(c.total_revenue) !== null)
  if (valid.length === 0) return null

  const sorted = sortByMetricDesc(valid, 'total_revenue', 'units_sold')
  const top = sorted[0]
  return {
    category: top.category,
    total_revenue: roundTo2(top.total_revenue),
    units_sold: toFiniteNumber(top.units_sold) ?? 0,
    revenue_share: toFiniteNumber(top.revenue_share),
    average_selling_price: toFiniteNumber(top.average_selling_price),
  }
}

// --- Outlet comparison insights ---

export function findOutletExtremes(outlets = []) {
  if (!Array.isArray(outlets)) {
    return { outlet_count: 0, highest: null, lowest: null, revenue_gap: null, revenue_ratio: null }
  }

  const valid = outlets.filter((o) => o && typeof o.outlet === 'string' && toFiniteNumber(o.total_revenue) !== null)
  if (valid.length === 0) {
    return { outlet_count: 0, highest: null, lowest: null, revenue_gap: null, revenue_ratio: null }
  }

  const sorted = sortByMetricDesc(valid, 'total_revenue', 'units_sold')
  const top = sorted[0]
  const highest = {
    outlet: top.outlet,
    city: top.city || '',
    total_revenue: roundTo2(top.total_revenue),
    units_sold: toFiniteNumber(top.units_sold) ?? 0,
    revenue_share: toFiniteNumber(top.revenue_share),
  }

  // Gap & comparison only make sense when at least 2 outlets are present.
  if (sorted.length < 2) {
    return {
      outlet_count: 1,
      highest,
      lowest: null,
      revenue_gap: null,
      revenue_ratio: null,
    }
  }

  const bottom = sorted[sorted.length - 1]
  const lowest = {
    outlet: bottom.outlet,
    city: bottom.city || '',
    total_revenue: roundTo2(bottom.total_revenue),
    units_sold: toFiniteNumber(bottom.units_sold) ?? 0,
    revenue_share: toFiniteNumber(bottom.revenue_share),
  }

  const revenueGap = roundTo2(highest.total_revenue - lowest.total_revenue)
  const revenueRatio =
    lowest.total_revenue > 0 ? roundTo2(highest.total_revenue / lowest.total_revenue) : null

  return {
    outlet_count: sorted.length,
    highest,
    lowest,
    revenue_gap: revenueGap,
    revenue_ratio: revenueRatio,
  }
}

// --- Product leader insights ---

export function findProductLeaders(items = []) {
  if (!Array.isArray(items)) {
    return { highest_revenue: null, highest_volume: null, highest_avg_price: null }
  }

  const validRevenue = items.filter((i) => i && typeof i.item === 'string' && toFiniteNumber(i.total_revenue) !== null)
  const validVolume = items.filter((i) => i && typeof i.item === 'string' && toFiniteNumber(i.units_sold) !== null)
  const validAvgPrice = items.filter(
    (i) =>
      i &&
      typeof i.item === 'string' &&
      (toFiniteNumber(i.units_sold) ?? 0) > 0 &&
      toFiniteNumber(i.average_selling_price) !== null &&
      i.average_selling_price > 0
  )

  const formatItem = (entry) => ({
    item: entry.item,
    category: entry.category || '',
    total_revenue: roundTo2(toFiniteNumber(entry.total_revenue) ?? 0),
    units_sold: toFiniteNumber(entry.units_sold) ?? 0,
    revenue_share: toFiniteNumber(entry.revenue_share),
    average_selling_price: toFiniteNumber(entry.average_selling_price),
  })

  return {
    highest_revenue:
      validRevenue.length > 0 ? formatItem(sortByMetricDesc(validRevenue, 'total_revenue', 'units_sold')[0]) : null,
    highest_volume:
      validVolume.length > 0 ? formatItem(sortByMetricDesc(validVolume, 'units_sold', 'total_revenue')[0]) : null,
    highest_avg_price:
      validAvgPrice.length > 0
        ? formatItem(sortByMetricDesc(validAvgPrice, 'average_selling_price', 'total_revenue')[0])
        : null,
  }
}

// --- Trend momentum & extremes ---

export function computeTrendInsights(trends = [], period = 'monthly') {
  if (!Array.isArray(trends)) {
    return {
      period,
      period_count: 0,
      first_period: null,
      last_period: null,
      change_amount: null,
      change_percent: null,
      direction: null,
      peak_period: null,
      lowest_period: null,
      average_revenue_per_period: null,
    }
  }

  const valid = trends
    .filter((entry) => entry && typeof entry.date === 'string' && toFiniteNumber(entry.total_revenue) !== null)
    .map((entry) => ({
      date: entry.date,
      total_revenue: roundTo2(entry.total_revenue),
      units_sold: toFiniteNumber(entry.units_sold) ?? 0,
    }))
    .sort((a, b) => a.date.localeCompare(b.date))

  if (valid.length === 0) {
    return {
      period,
      period_count: 0,
      first_period: null,
      last_period: null,
      change_amount: null,
      change_percent: null,
      direction: null,
      peak_period: null,
      lowest_period: null,
      average_revenue_per_period: null,
    }
  }

  const first = valid[0]
  const last = valid[valid.length - 1]
  const totalRevenue = valid.reduce((sum, entry) => sum + entry.total_revenue, 0)
  const averageRevenue = roundTo2(totalRevenue / valid.length)

  const byRevenueDesc = sortByMetricDesc(valid, 'total_revenue', 'units_sold')
  const peak = byRevenueDesc[0]
  const lowest = byRevenueDesc[byRevenueDesc.length - 1]

  let changeAmount = null
  let changePercent = null
  let direction = null

  // Compare first and latest periods only when at least 2 periods exist.
  if (valid.length >= 2) {
    changeAmount = roundTo2(last.total_revenue - first.total_revenue)
    if (first.total_revenue > 0) {
      changePercent = roundTo2(((last.total_revenue - first.total_revenue) / first.total_revenue) * 100)
    }
    direction = changeAmount > 0 ? 'up' : changeAmount < 0 ? 'down' : 'flat'
  }

  return {
    period,
    period_count: valid.length,
    first_period: first,
    last_period: last,
    change_amount: changeAmount,
    change_percent: changePercent,
    direction,
    peak_period: peak,
    lowest_period: lowest,
    average_revenue_per_period: averageRevenue,
  }
}

// Combines all insight sections into a single structured result for React rendering.
export function buildReportInsights({
  summary = null,
  categories = [],
  outlets = [],
  items = [],
  trends = [],
  trendPeriod = 'monthly',
} = {}) {
  const topCategory = findTopCategory(categories)
  const outletExtremes = findOutletExtremes(outlets)
  const productLeaders = findProductLeaders(items)
  const trendInsights = computeTrendInsights(trends, trendPeriod)

  return {
    summary: {
      total_records: toFiniteNumber(summary?.total_records) ?? 0,
      total_revenue: toFiniteNumber(summary?.total_revenue) ?? 0,
      total_units_sold: toFiniteNumber(summary?.total_units_sold) ?? 0,
      average_revenue_per_record: toFiniteNumber(summary?.average_revenue_per_record) ?? 0,
    },
    top_category: topCategory,
    outlet_comparison: outletExtremes,
    product_leaders: productLeaders,
    trend_insights: trendInsights,
  }
}
