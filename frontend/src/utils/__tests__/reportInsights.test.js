import { describe, expect, it } from 'vitest'
import {
  buildReportInsights,
  computeTrendInsights,
  findOutletExtremes,
  findProductLeaders,
  findTopCategory,
} from '../reportInsights'

describe('utils/reportInsights.js', () => {
  it('computes category, outlet, product, and trend leaders accurately', () => {
    const result = buildReportInsights({
      summary: { total_records: 8, total_revenue: 14870, total_units_sold: 89, average_revenue_per_record: 1858.75 },
      categories: [
        { category: 'Bakery', total_revenue: 750, units_sold: 5, revenue_share: 5.04, average_selling_price: 150 },
        { category: 'Coffee', total_revenue: 10160, units_sold: 50, revenue_share: 68.33, average_selling_price: 203.2 },
      ],
      outlets: [
        { outlet: 'Bandra', city: 'Mumbai', total_revenue: 8300, units_sold: 58, revenue_share: 55.82 },
        { outlet: 'Koregaon Park', city: 'Pune', total_revenue: 3930, units_sold: 19, revenue_share: 26.43 },
        { outlet: 'Indiranagar', city: 'Bengaluru', total_revenue: 2640, units_sold: 12, revenue_share: 17.75 },
      ],
      items: [
        { item: 'Cappuccino', category: 'Coffee', total_revenue: 5600, units_sold: 28, average_selling_price: 200 },
        { item: 'Masala Chai', category: 'Tea', total_revenue: 2700, units_sold: 30, average_selling_price: 90 },
        { item: 'Cold Brew', category: 'Coffee', total_revenue: 1920, units_sold: 8, average_selling_price: 240 },
      ],
      trends: [
        { date: '2026-10', total_revenue: 2750, units_sold: 15 },
        { date: '2026-11', total_revenue: 12120, units_sold: 74 },
      ],
      trendPeriod: 'monthly',
    })

    expect(result.top_category.category).toBe('Coffee')
    expect(result.outlet_comparison.highest.outlet).toBe('Bandra')
    expect(result.outlet_comparison.lowest.outlet).toBe('Indiranagar')
    expect(result.outlet_comparison.revenue_gap).toBe(5660)
    expect(result.outlet_comparison.revenue_ratio).toBe(3.14)
    expect(result.product_leaders.highest_revenue.item).toBe('Cappuccino')
    expect(result.product_leaders.highest_volume.item).toBe('Masala Chai')
    expect(result.product_leaders.highest_avg_price.item).toBe('Cold Brew')
    expect(result.trend_insights.change_amount).toBe(9370)
    expect(result.trend_insights.change_percent).toBe(340.73)
    expect(result.trend_insights.direction).toBe('up')
    expect(result.trend_insights.peak_period.date).toBe('2026-11')
    expect(result.trend_insights.lowest_period.date).toBe('2026-10')
    expect(result.trend_insights.average_revenue_per_period).toBe(7435)
  })

  it('handles empty datasets safely', () => {
    expect(findTopCategory([])).toBeNull()
    expect(findOutletExtremes([])).toEqual({
      outlet_count: 0,
      highest: null,
      lowest: null,
      revenue_gap: null,
      revenue_ratio: null,
    })
    expect(findProductLeaders([])).toEqual({
      highest_revenue: null,
      highest_volume: null,
      highest_avg_price: null,
    })
    expect(computeTrendInsights([])).toMatchObject({
      period_count: 0,
      change_amount: null,
      change_percent: null,
      direction: null,
      average_revenue_per_period: null,
    })
  })

  it('handles single-outlet and single-period cases cleanly', () => {
    const singleOutlet = findOutletExtremes([
      { outlet: 'Bandra', city: 'Mumbai', total_revenue: 8300, units_sold: 58, revenue_share: 100 },
    ])
    expect(singleOutlet.outlet_count).toBe(1)
    expect(singleOutlet.highest.outlet).toBe('Bandra')
    expect(singleOutlet.lowest).toBeNull()
    expect(singleOutlet.revenue_gap).toBeNull()
    expect(singleOutlet.revenue_ratio).toBeNull()

    const singlePeriod = computeTrendInsights([{ date: '2026-11', total_revenue: 5000, units_sold: 40 }])
    expect(singlePeriod.period_count).toBe(1)
    expect(singlePeriod.change_amount).toBeNull()
    expect(singlePeriod.change_percent).toBeNull()
    expect(singlePeriod.direction).toBeNull()
    expect(singlePeriod.average_revenue_per_period).toBe(5000)
  })

  it('handles zero denominators and excludes zero-quantity avg prices', () => {
    const trend = computeTrendInsights([
      { date: '2026-11-01', total_revenue: 0, units_sold: 0 },
      { date: '2026-11-02', total_revenue: 500, units_sold: 5 },
    ])
    expect(trend.change_amount).toBe(500)
    expect(trend.change_percent).toBeNull()
    expect(trend.direction).toBe('up')

    const leaders = findProductLeaders([
      { item: 'ZeroItem', category: 'Coffee', total_revenue: 0, units_sold: 0, average_selling_price: 0 },
    ])
    expect(leaders.highest_avg_price).toBeNull()
  })
})
