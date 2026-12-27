import { describe, expect, it } from 'vitest'
import {
  customRangeSchema,
  formatMoney,
  presetRange,
  chartDate,
  chartLabel,
  snapshotSchema,
} from '@/features/dashboard/dashboard-domain'

describe('Dashboard domain', () => {
  it('uses inclusive calendar dates for presets, including leap months and year boundaries', () => {
    expect(presetRange('this-month', '2026-12-27')).toEqual({
      from: '2026-12-01',
      to: '2026-12-27',
    })
    expect(presetRange('last-month', '2026-01-15')).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    })
    expect(presetRange('last-month', '2028-03-15')).toEqual({
      from: '2028-02-01',
      to: '2028-02-29',
    })
    expect(presetRange('this-year', '2026-12-27')).toEqual({
      from: '2026-01-01',
      to: '2026-12-27',
    })
    expect(presetRange('all-time', '2026-12-27')).toEqual({
      from: null,
      to: '2026-12-27',
    })
  })
  it('rejects invalid custom dates and permits a single day', () => {
    expect(
      customRangeSchema.safeParse({ from: '2026-12-02', to: '2026-12-01' })
        .success,
    ).toBe(false)
    expect(
      customRangeSchema.safeParse({ from: '2026-02-29', to: '2026-03-01' })
        .success,
    ).toBe(false)
    expect(
      customRangeSchema.safeParse({ from: '2028-02-29', to: '2028-02-29' })
        .success,
    ).toBe(true)
  })
  it('formats signed and oversized exact totals with all minor units', () => {
    expect(formatMoney('18014398509481982', 'NIO')).toBe(
      'NIO 180,143,985,094,819.82',
    )
    expect(formatMoney('-1', 'USD')).toBe('USD -0.01')
    expect(formatMoney('-123456', 'USD')).toBe('USD -1,234.56')
  })
  it('keeps chart labels on the calendar date across time zones', () => {
    expect(chartLabel(chartDate('2026-12-01'), 'day')).toBe('Dec 1')
    expect(chartLabel(chartDate('2026-12-31'), 'month')).toBe('Dec 2026')
  })
  it('validates complete currency summaries and rejects numeric money fields', () => {
    const nio = {
      currency: 'NIO',
      income: '10',
      expenses: '0',
      opening: '0',
      balance: '10',
      count: 1,
    }
    const snapshot = {
      summaries: [nio, { ...nio, currency: 'USD' }],
      granularity: 'day',
      timeline: [],
      categories: [],
      recent: [],
    }
    expect(snapshotSchema.safeParse(snapshot).success).toBe(true)
    expect(
      snapshotSchema.safeParse({ ...snapshot, summaries: [nio, nio] }).success,
    ).toBe(false)
    expect(
      snapshotSchema.safeParse({
        ...snapshot,
        summaries: [
          { ...nio, income: 10 },
          { ...nio, currency: 'USD' },
        ],
      }).success,
    ).toBe(false)
  })
})
