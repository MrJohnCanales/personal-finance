import { describe, expect, it } from 'vitest'
import { savingsPeriodSchema } from '@/features/finances/savings-period-domain'
import { savingsPeriodFixture } from './savings-period-fixture'

const snapshot = savingsPeriodFixture({
  range: { from: '2026-12-01', to: '2026-12-28' },
  previous: { from: '2026-11-01', to: '2026-11-28' },
  granularity: 'month',
})

describe('Savings period data', () => {
  it('validates exact native-currency flows and account balances', () => {
    expect(savingsPeriodSchema.safeParse(snapshot).success).toBe(true)
    const large = {
      ...snapshot.current[1],
      saved: '18014398509481982',
      spent: '1',
      net: '18014398509481981',
      reserved: '18014398509481981',
      available: '70000',
      total: '18014398509551981',
    }
    expect(
      savingsPeriodSchema.safeParse({
        ...snapshot,
        current: [snapshot.current[0], large],
      }).success,
    ).toBe(true)
    expect(
      savingsPeriodSchema.safeParse({
        ...snapshot,
        current: [snapshot.current[0], { ...large, available: '70001' }],
      }).success,
    ).toBe(false)
    expect(
      savingsPeriodSchema.safeParse({
        ...snapshot,
        current: [snapshot.current[0], { ...large, saved: 'invalid' }],
      }).success,
    ).toBe(false)
    expect(
      savingsPeriodSchema.safeParse({ ...snapshot, current: [large, large] })
        .success,
    ).toBe(false)
  })
  it('rejects inconsistent trend totals and accepts negative net savings', () => {
    const row = {
      ...snapshot.trend[0],
      saved: '0',
      withdrawn: '200',
      spent: '100',
      net: '-300',
    }
    expect(
      savingsPeriodSchema.safeParse({ ...snapshot, trend: [row] }).success,
    ).toBe(true)
    expect(
      savingsPeriodSchema.safeParse({
        ...snapshot,
        trend: [{ ...row, net: '300' }],
      }).success,
    ).toBe(false)
    expect(
      savingsPeriodSchema.safeParse({
        ...snapshot,
        trend: [{ ...row, net: 300 }],
      }).success,
    ).toBe(false)
  })
})
