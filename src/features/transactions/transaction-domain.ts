import { z } from 'zod'
import { parseExchangeRate } from '@/lib/exchange-rate'
import type { Database } from '@/lib/database.types'
import { normalizeDecimalInput, parseMinorUnits } from '@/lib/money'
import type { Language } from '@/lib/i18n'
export { parseMinorUnits, decimalAmount, displayAmount } from '@/lib/money'
export { localToday } from '@/lib/financial-period'

export type Category = Database['public']['Tables']['categories']['Row']
export type Transaction = Database['public']['Tables']['transactions']['Row']
export const kinds = ['expense', 'income'] as const
export const currencies = ['NIO', 'USD'] as const

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a category name.')
    .max(80, 'Use at most 80 characters.'),
  kind: z.enum(kinds),
})

export type CategoryValues = z.infer<typeof categorySchema>

export function createTransactionSchema(language: Language = 'en') {
  return z.object({
    kind: z.enum(kinds),
    category_id: z.uuid('Select a category.'),
    account_id: z.uuid('Select an account.'),
    amount: z
      .string()
      .transform((value) => normalizeDecimalInput(value, language))
      .refine(
        (value) => parseMinorUnits(value) !== null,
        'Enter a positive amount with up to two decimal places within the supported range.',
      ),
    currency: z.enum(currencies),
    exchange_rate: z
      .string()
      .refine(
        (value) => !value.trim() || parseExchangeRate(value, language) !== null,
        'Enter a positive exchange rate with up to four decimal places.',
      )
      .optional(),
    description: z.string().trim().max(500, 'Use at most 500 characters.'),
    transaction_date: z.iso.date('Enter a valid date.'),
  })
}

export const transactionSchema = createTransactionSchema()

export type TransactionValues = z.infer<typeof transactionSchema>

export const filterSchema = z
  .object({
    search: z.string().trim().max(500, 'Use at most 500 characters.'),
    kind: z.enum(['', ...kinds]),
    currency: z.enum(['', ...currencies]),
    category: z.union([z.literal(''), z.uuid()]),
    account: z.union([z.literal(''), z.literal('unassigned'), z.uuid()]),
    from: z.union(
      [z.literal(''), z.iso.date('Enter a valid start date.')],
      'Enter a valid start date.',
    ),
    to: z.union(
      [z.literal(''), z.iso.date('Enter a valid end date.')],
      'Enter a valid end date.',
    ),
    sort: z.enum(['newest', 'oldest', 'highest', 'lowest']),
  })
  .refine((values) => !values.from || !values.to || values.from <= values.to, {
    path: ['to'],
    message: 'End date must be on or after start date.',
  })

export type Filters = z.infer<typeof filterSchema>

export const defaultFilters: Filters = {
  search: '',
  kind: '',
  currency: '',
  category: '',
  account: '',
  from: '',
  to: '',
  sort: 'newest',
}

export function filtersFromSearch(params: URLSearchParams): Filters {
  const values = Object.fromEntries(
    Object.keys(defaultFilters).map((key) => [
      key,
      (key === 'search'
        ? null
        : params.get(key === 'kind' ? 'filterKind' : key)) ??
        defaultFilters[key as keyof Filters],
    ]),
  )
  const parsed = filterSchema.safeParse(values)
  return parsed.success ? parsed.data : defaultFilters
}

export function filtersToSearch(params: URLSearchParams, filters: Filters) {
  const next = new URLSearchParams(params)
  next.delete('search')
  for (const key of Object.keys(defaultFilters) as (keyof Filters)[]) {
    if (key === 'search') continue
    const parameter = key === 'kind' ? 'filterKind' : key
    if (filters[key] === defaultFilters[key]) next.delete(parameter)
    else next.set(parameter, filters[key])
  }
  return next
}

export const pageSize = 20
