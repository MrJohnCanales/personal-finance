import {
  endOfMonth,
  format,
  parseISO,
  startOfMonth,
  startOfYear,
  subMonths,
} from 'date-fns'
import { z } from 'zod'
import {
  currencies,
  displayAmount,
  kinds,
  localToday,
} from '@/features/transactions/transaction-domain'
import type { Currency } from '@/lib/database.types'

export const periods = [
  'this-month',
  'last-month',
  'this-year',
  'all-time',
  'custom',
] as const
export type Period = (typeof periods)[number]
export type DateRange = { from: string | null; to: string }

export const customRangeSchema = z
  .object({
    from: z.iso.date('Enter a valid start date.'),
    to: z.iso.date('Enter a valid end date.'),
  })
  .refine((range) => range.from <= range.to, {
    path: ['to'],
    message: 'End date must be on or after start date.',
  })

export type CustomRange = z.infer<typeof customRangeSchema>

export function presetRange(
  period: Exclude<Period, 'custom'>,
  today = localToday(),
): DateRange {
  const date = parseISO(today)
  const calendarDate = (value: Date) => format(value, 'yyyy-MM-dd')
  if (period === 'all-time') return { from: null, to: today }
  if (period === 'last-month') {
    const previous = subMonths(date, 1)
    return {
      from: calendarDate(startOfMonth(previous)),
      to: calendarDate(endOfMonth(previous)),
    }
  }
  const start = period === 'this-year' ? startOfYear(date) : startOfMonth(date)
  return { from: calendarDate(start), to: today }
}

const minor = z.string().regex(/^-?\d+$/)
const currency = z.enum(currencies)
const summarySchema = z.object({
  currency,
  income: minor,
  expenses: minor,
  balance: minor,
  opening: minor,
  count: z.number().int().nonnegative(),
})
const pointSchema = z.object({
  currency,
  date: z.iso.date(),
  income: minor,
  expenses: minor,
  balance: minor,
})

export const snapshotSchema = z.object({
  summaries: z
    .array(summarySchema)
    .length(2)
    .refine(
      (rows) =>
        rows.some((row) => row.currency === 'NIO') &&
        rows.some((row) => row.currency === 'USD'),
    ),
  granularity: z.enum(['day', 'month', 'year']),
  timeline: z.array(pointSchema),
  categories: z.array(
    z.object({ currency, id: z.uuid(), name: z.string(), amount: minor }),
  ),
  recent: z
    .array(
      z.object({
        id: z.uuid(),
        currency,
        kind: z.enum(kinds),
        amount: minor,
        description: z.string(),
        date: z.iso.date(),
        category: z.string(),
      }),
    )
    .max(5),
})

export type DashboardSnapshot = z.infer<typeof snapshotSchema>
export type DashboardSummary = z.infer<typeof summarySchema>

export function formatMoney(value: string, code: Currency) {
  return `${code} ${displayAmount(BigInt(value))}`
}

// Date-only keys are represented in UTC for chart coordinates. They remain
// calendar dates regardless of the viewer's time zone.
export function chartDate(date: string) {
  return Date.parse(date + 'T00:00:00Z')
}

export function chartLabel(
  date: number,
  granularity: DashboardSnapshot['granularity'],
) {
  return new Intl.DateTimeFormat('en', {
    timeZone: 'UTC',
    ...(granularity === 'day'
      ? { month: 'short', day: 'numeric' }
      : granularity === 'month'
        ? { month: 'short', year: 'numeric' }
        : { year: 'numeric' }),
  }).format(date)
}
