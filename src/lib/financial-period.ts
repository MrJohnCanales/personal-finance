import {
  endOfMonth,
  format,
  parseISO,
  startOfMonth,
  startOfYear,
  subMonths,
} from 'date-fns'
import { z } from 'zod'
import { locales, type Language } from './i18n'

export function localToday(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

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

// Date-only keys remain calendar dates regardless of the viewer's time zone.
export function chartDate(date: string) {
  return Date.parse(date + 'T00:00:00Z')
}

export function chartLabel(
  date: number,
  granularity: 'day' | 'month' | 'year',
  language: Language = 'en',
) {
  return new Intl.DateTimeFormat(locales[language], {
    timeZone: 'UTC',
    ...(granularity === 'day'
      ? { month: 'short', day: 'numeric' }
      : granularity === 'month'
        ? { month: 'short', year: 'numeric' }
        : { year: 'numeric' }),
  }).format(date)
}

export function formatCalendarDate(date: string, language: Language = 'en') {
  return new Intl.DateTimeFormat(locales[language], {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(chartDate(date))
}
