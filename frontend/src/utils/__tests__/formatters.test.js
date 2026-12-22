import { describe, expect, it } from 'vitest'
import {
  formatCompactINR,
  formatINR,
  formatNumber,
  formatShortDate,
  formatShortMonth,
} from '../formatters'

describe('utils/formatters.js', () => {
  it('formats Indian Rupee currency and compact axis labels', () => {
    expect(formatINR(111603230)).toBe('₹11,16,03,230')
    expect(formatCompactINR(500)).toBe('₹500')
    expect(formatCompactINR(12000)).toBe('₹12k')
    expect(formatCompactINR(18280)).toBe('₹18.3k')
    expect(formatCompactINR(5867740)).toBe('₹58.7L')
    expect(formatCompactINR(26048900)).toBe('₹2.6Cr')
    expect(formatCompactINR(-2500)).toBe('-₹2.5k')
  })

  it('formats numbers and dates without timezone shifts', () => {
    expect(formatNumber(674277)).toBe('6,74,277')
    expect(formatShortDate('2026-11-30')).toBe('30 Nov')
    expect(formatShortMonth('2024-12')).toBe("Dec '24")
    expect(formatShortMonth('2026-11')).toBe("Nov '26")
    expect(formatShortMonth('2026-11-30')).toBe('30 Nov')
  })

  it('handles invalid values gracefully', () => {
    expect(formatINR(NaN)).toBe('—')
    expect(formatINR(null)).toBe('—')
    expect(formatCompactINR(Infinity)).toBe('')
    expect(formatNumber(undefined)).toBe('—')
    expect(formatShortDate(null)).toBe('')
    expect(formatShortMonth(undefined)).toBe('')
  })
})
