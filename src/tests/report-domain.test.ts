import { describe, expect, it } from 'vitest'
import { presetRange } from '@/lib/financial-period'
import {
  formatPercent,
  previousRange,
  savingsRate,
  savingsRateChange,
  reportSchema,
  reportBucketRange,
} from '@/features/reports/report-domain'

describe('Report calculations', () => {
  it('clips report drill-down to selected date boundaries across months and years', () => {
    expect(
      reportBucketRange('2028-02-01', 'month', {
        from: '2028-02-12',
        to: '2028-03-04',
      }),
    ).toEqual({ from: '2028-02-12', to: '2028-02-29' })
    expect(
      reportBucketRange('2028-01-01', 'year', {
        from: '2028-02-12',
        to: '2028-03-04',
      }),
    ).toEqual({ from: '2028-02-12', to: '2028-03-04' })
  })
  it('compares month-to-date and year-to-date to matching prior calendar periods', () => {
    expect(
      previousRange(presetRange('this-month', '2028-03-31'), 'this-month'),
    ).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(
      previousRange(presetRange('last-month', '2026-01-15'), 'last-month'),
    ).toEqual({ from: '2025-11-01', to: '2025-11-30' })
    expect(
      previousRange(presetRange('this-year', '2028-02-29'), 'this-year'),
    ).toEqual({ from: '2027-01-01', to: '2027-02-28' })
  })
  it('compares custom ranges to the immediately preceding equal-length range', () => {
    expect(
      previousRange({ from: '2026-03-01', to: '2026-03-07' }, 'custom'),
    ).toEqual({ from: '2026-02-22', to: '2026-02-28' })
    expect(
      previousRange({ from: '2026-01-01', to: '2026-01-01' }, 'custom'),
    ).toEqual({ from: '2025-12-31', to: '2025-12-31' })
    expect(
      previousRange({ from: null, to: '2026-12-27' }, 'all-time'),
    ).toBeNull()
  })
  it('calculates and rounds percentages using exact signed integer arithmetic', () => {
    expect(formatPercent(1n, 3n)).toBe('33.33%')
    expect(formatPercent(2n, 3n)).toBe('66.67%')
    expect(formatPercent(-1n, 3n)).toBe('-33.33%')
    expect(formatPercent(18014398509481982n, 36028797018963964n)).toBe('50.00%')
    expect(formatPercent(0n, 200n)).toBe('0.00%')
    expect(formatPercent(10n, 0n)).toBeNull()
  })
  it('calculates positive and negative savings rates and exact percentage-point change', () => {
    const current = { income: '300', expenses: '100', net: '200', count: 2 }
    const previous = { income: '300', expenses: '200', net: '100', count: 2 }
    expect(savingsRate(current)).toBe('66.67%')
    expect(savingsRateChange(current, previous)).toBe('+33.33 pp')
    expect(
      savingsRate({ income: '100', expenses: '400', net: '-300', count: 2 }),
    ).toBe('-300.00%')
    expect(
      savingsRate({ income: '0', expenses: '100', net: '-100', count: 1 }),
    ).toBeNull()
  })
  it('requires string amounts and a supported report grouping', () => {
    const current = { income: '10', expenses: '0', net: '10', count: 1 }
    const report = {
      currency: 'NIO',
      granularity: 'month',
      current,
      previous: null,
      trend: [],
      categories: [],
    }
    expect(reportSchema.safeParse(report).success).toBe(true)
    expect(
      reportSchema.safeParse({ ...report, current: { ...current, income: 10 } })
        .success,
    ).toBe(false)
    expect(
      reportSchema.safeParse({ ...report, granularity: 'day' }).success,
    ).toBe(false)
  })
})
