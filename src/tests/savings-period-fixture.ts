import type {
  SavingsPeriodMetrics,
  SavingsPeriodSelection,
  SavingsPeriodSnapshot,
} from '@/features/finances/savings-period-domain'

export const savingsPeriodRows: SavingsPeriodMetrics[] = [
  {
    currency: 'NIO',
    saved: '1000',
    withdrawn: '200',
    spent: '100',
    net: '700',
    opening_reserved: '300',
    reserved: '1000',
    available: '4000',
    total: '5000',
  },
  {
    currency: 'USD',
    saved: '30000',
    withdrawn: '0',
    spent: '10000',
    net: '20000',
    opening_reserved: '0',
    reserved: '20000',
    available: '70000',
    total: '90000',
  },
]

export function savingsPeriodFixture(
  selection: SavingsPeriodSelection,
): SavingsPeriodSnapshot {
  return {
    current: savingsPeriodRows,
    previous: selection.previous
      ? [
          {
            currency: 'NIO',
            saved: '300',
            withdrawn: '0',
            spent: '0',
            net: '300',
            opening_reserved: '0',
            reserved: '300',
            available: '4000',
            total: '4300',
          },
          {
            currency: 'USD',
            saved: '0',
            withdrawn: '0',
            spent: '0',
            net: '0',
            opening_reserved: '0',
            reserved: '0',
            available: '100000',
            total: '100000',
          },
        ]
      : null,
    trend: selection.granularity
      ? savingsPeriodRows.map(({ currency, saved, withdrawn, spent, net }) => ({
          currency,
          date: '2026-12-01',
          saved,
          withdrawn,
          spent,
          net,
        }))
      : [],
  }
}
