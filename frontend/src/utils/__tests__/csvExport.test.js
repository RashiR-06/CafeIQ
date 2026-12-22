import { describe, expect, it, vi } from 'vitest'
import {
  buildCategoriesCsv,
  buildCombinedReportCsv,
  buildOutletsCsv,
  buildProductsCsv,
  buildReportFilename,
  buildSummaryCsv,
  buildTrendsCsv,
  downloadCsv,
  escapeCsvCell,
} from '../csvExport'

describe('utils/csvExport.js', () => {
  it('escapes commas, quotes, newlines, and nullish values per RFC 4180', () => {
    expect(escapeCsvCell('Café, Pune')).toBe('"Café, Pune"')
    expect(escapeCsvCell('He said "hi"')).toBe('"He said ""hi"""')
    expect(escapeCsvCell('Line 1\nLine 2')).toBe('"Line 1\nLine 2"')
    expect(escapeCsvCell(null)).toBe('')
    expect(escapeCsvCell(undefined)).toBe('')
    expect(escapeCsvCell(NaN)).toBe('')
  })

  it('neutralizes string formula injection while keeping finite numeric negatives numeric', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)")
    expect(escapeCsvCell('+1+1')).toBe("'+1+1")
    expect(escapeCsvCell('-cmd')).toBe("'-cmd")
    expect(escapeCsvCell('@evil')).toBe("'@evil")
    expect(escapeCsvCell('\t=1')).toBe("'\t=1")
    expect(escapeCsvCell('=A,"B"')).toBe('"\'=A,""B"""')
    expect(escapeCsvCell(-250)).toBe('-250')
  })

  it('generates clean filenames reflecting active outlet and date filters', () => {
    expect(buildReportFilename('report', {})).toBe('cafeiq-report-all-outlets-all-time.csv')
    expect(
      buildReportFilename('categories', {
        outlet: 'Koregaon Park',
        start_date: '2026-11-01',
        end_date: '2026-11-30',
      })
    ).toBe('cafeiq-categories-koregaon-park-2026-11-01-to-2026-11-30.csv')
  })

  it('builds all six CSV exports accurately', () => {
    const summary = {
      total_records: 8,
      total_revenue: 14870,
      total_units_sold: 89,
      average_revenue_per_record: 1858.75,
    }
    const categories = [
      { category: 'Coffee', units_sold: 50, total_revenue: 10160, revenue_share: 68.33, average_selling_price: 203.2 },
    ]
    const outlets = [
      { outlet: 'Bandra', city: 'Mumbai', units_sold: 58, total_revenue: 8300, revenue_share: 55.82, average_selling_price: 143.1 },
    ]
    const items = [
      { item: 'Cappuccino', category: 'Coffee', units_sold: 28, total_revenue: 5600, revenue_share: 37.66, average_selling_price: 200 },
    ]
    const trends = [{ date: '2026-11', units_sold: 74, total_revenue: 12120 }]

    const sCsv = buildSummaryCsv(summary, { outletLabel: 'Bandra', dateRangeLabel: 'All Time' })
    expect(sCsv).toContain('Outlet Filter,Bandra')
    expect(sCsv).toContain('Average Item Price (INR),167.08')

    expect(buildCategoriesCsv(categories).split('\r\n')).toHaveLength(2)
    expect(buildOutletsCsv(outlets).split('\r\n')).toHaveLength(2)
    expect(buildProductsCsv(items).split('\r\n')).toHaveLength(2)
    expect(buildTrendsCsv(trends, 'monthly').split('\r\n')).toEqual([
      'Month,Units Sold,Total Revenue (INR)',
      '2026-11,74,12120',
    ])

    const full = buildCombinedReportCsv({
      summary,
      categories,
      outlets,
      items,
      trends,
      trendPeriod: 'monthly',
      outletLabel: 'Bandra',
      dateRangeLabel: 'All Time',
    })
    expect(full).toContain('Sales Summary')
    expect(full).toContain('Category Performance')
    expect(full).toContain('Outlet Performance')
    expect(full).toContain('Top Products')
    expect(full).toContain('Sales Trends (monthly)')
  })

  it('handles empty datasets safely with header-only rows', () => {
    expect(buildCategoriesCsv([]).split('\r\n')).toHaveLength(1)
    expect(buildOutletsCsv([]).split('\r\n')).toHaveLength(1)
    expect(buildProductsCsv([]).split('\r\n')).toHaveLength(1)
    expect(buildTrendsCsv([], 'daily')).toBe('Date,Units Sold,Total Revenue (INR)')
  })

  it('triggers a browser download and revokes the object URL', () => {
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:cafeiq-test')
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    downloadCsv('A,B\r\n1,2', 'sample.csv')

    expect(createUrl).toHaveBeenCalledOnce()
    expect(clickSpy).toHaveBeenCalledOnce()
    expect(revokeUrl).toHaveBeenCalledWith('blob:cafeiq-test')
  })
})
