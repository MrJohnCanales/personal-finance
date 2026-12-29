import {
  differenceInCalendarDays,
  endOfMonth,
  endOfYear,
  format,
  parseISO,
  startOfMonth,
  subDays,
  subMonths,
  subYears,
} from 'date-fns'
import { z } from 'zod'
import type { Currency } from '@/lib/database.types'
import { displayAmount } from '@/lib/money'
import type { Language } from '@/lib/i18n'
import type { DateRange, Period } from '@/lib/financial-period'
import type { TransactionKind } from '@/lib/database.types'

export const granularities = ['month', 'year'] as const
export type Granularity = (typeof granularities)[number]
export type ReportSelection = {
  range: DateRange
  period: Period
  currency: Currency | null
  granularity: Granularity
}

export function reportTransactionsLink(
  range: DateRange,
  category?: { id: string; kind: TransactionKind },
) {
  const params = new URLSearchParams({ to: range.to })
  if (range.from) params.set('from', range.from)
  if (category) {
    params.set('category', category.id)
    params.set('filterKind', category.kind)
  }
  return `/transactions?${params}`
}

export function reportBucketRange(
  date: string,
  granularity: Granularity,
  selection: DateRange,
): DateRange {
  const end = format(
    granularity === 'month'
      ? endOfMonth(parseISO(date))
      : endOfYear(parseISO(date)),
    'yyyy-MM-dd',
  )
  return {
    from: selection.from && selection.from > date ? selection.from : date,
    to: selection.to < end ? selection.to : end,
  }
}

export function previousRange(
  range: DateRange,
  period: Period,
): DateRange | null {
  if (!range.from || period === 'all-time') return null
  const from = parseISO(range.from)
  const to = parseISO(range.to)
  let previousFrom: Date
  let previousTo: Date
  if (period === 'last-month') {
    const previousMonth = subMonths(from, 1)
    previousFrom = startOfMonth(previousMonth)
    previousTo = endOfMonth(previousMonth)
  } else if (period === 'this-month') {
    previousFrom = subMonths(from, 1)
    previousTo = subMonths(to, 1)
  } else if (period === 'this-year') {
    previousFrom = subYears(from, 1)
    previousTo = subYears(to, 1)
  } else {
    const days = differenceInCalendarDays(to, from) + 1
    previousFrom = subDays(from, days)
    previousTo = subDays(from, 1)
  }
  if (previousFrom.getFullYear() < 1) return null
  return {
    from: format(previousFrom, 'yyyy-MM-dd'),
    to: format(previousTo, 'yyyy-MM-dd'),
  }
}

const unsigned = z.string().regex(/^\d+$/)
const signed = z.string().regex(/^-?\d+$/)
const totalsSchema = z.object({
  income: unsigned,
  expenses: unsigned,
  net: signed,
  count: z.number().int().nonnegative(),
})
export const reportSchema = z.object({
  currency: z.enum(['NIO', 'USD']),
  granularity: z.enum(granularities),
  current: totalsSchema,
  previous: totalsSchema.nullable(),
  trend: z.array(totalsSchema.extend({ date: z.iso.date() })),
  categories: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      kind: z.enum(['income', 'expense']),
      amount: unsigned,
      count: z.number().int().nonnegative(),
    }),
  ),
})
export type ReportSnapshot = z.infer<typeof reportSchema>
export type ReportTotals = z.infer<typeof totalsSchema>

// A percentage is represented in hundredths of a percentage point. Round only
// at the final display boundary; no floating-point arithmetic is involved.
export function percentBasisPoints(
  numerator: bigint,
  denominator: bigint,
): bigint | null {
  if (denominator <= 0n) return null
  const magnitude = numerator < 0n ? -numerator : numerator
  const rounded = (magnitude * 10000n + denominator / 2n) / denominator
  return numerator < 0n ? -rounded : rounded
}

export function formatPercent(
  numerator: bigint,
  denominator: bigint,
  language: Language = 'en',
): string | null {
  const basisPoints = percentBasisPoints(numerator, denominator)
  return basisPoints === null
    ? null
    : `${displayAmount(basisPoints, language)}%`
}

export function savingsRate(totals: ReportTotals, language: Language = 'en') {
  return formatPercent(BigInt(totals.net), BigInt(totals.income), language)
}

export function savingsRateChange(
  current: ReportTotals,
  previous: ReportTotals,
  language: Language = 'en',
) {
  const currentIncome = BigInt(current.income)
  const previousIncome = BigInt(previous.income)
  if (currentIncome <= 0n || previousIncome <= 0n) return null
  const numerator =
    BigInt(current.net) * previousIncome - BigInt(previous.net) * currentIncome
  const change = percentBasisPoints(numerator, currentIncome * previousIncome)
  return change === null
    ? null
    : `${change > 0n ? '+' : ''}${displayAmount(change, language)} pp`
}
