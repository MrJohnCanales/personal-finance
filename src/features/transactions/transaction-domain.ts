import { z } from 'zod'
import type { Database } from '@/lib/database.types'

export type Category = Database['public']['Tables']['categories']['Row']
export type Transaction = Database['public']['Tables']['transactions']['Row']
export const kinds = ['expense', 'income'] as const
export const currencies = ['NIO', 'USD'] as const

export const categorySchema = z.object({
  name: z.string().trim().min(1, 'Enter a category name.').max(80),
  kind: z.enum(kinds),
})

export type CategoryValues = z.infer<typeof categorySchema>

export function parseMinorUnits(value: string): number | null {
  const match = /^(\d{1,16})(?:\.(\d{1,2}))?$/.exec(value.trim())
  if (!match) return null
  const amount =
    BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'))
  return amount > 0n && amount <= BigInt(Number.MAX_SAFE_INTEGER)
    ? Number(amount)
    : null
}

export function decimalAmount(minor: number | bigint): string {
  const signed = BigInt(minor)
  const amount = signed < 0n ? -signed : signed
  return `${signed < 0n ? '-' : ''}${amount / 100n}.${String(amount % 100n).padStart(2, '0')}`
}

export function displayAmount(minor: number | bigint): string {
  const [whole, fraction] = decimalAmount(minor).split('.')
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction}`
}

export function localToday(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export const transactionSchema = z.object({
  kind: z.enum(kinds),
  category_id: z.uuid('Select a category.'),
  amount: z
    .string()
    .refine(
      (value) => parseMinorUnits(value) !== null,
      'Enter a positive amount with up to two decimal places within the supported range.',
    ),
  currency: z.enum(currencies),
  description: z.string().trim().max(500),
  transaction_date: z.iso.date('Enter a valid date.'),
})

export type TransactionValues = z.infer<typeof transactionSchema>

export const filterSchema = z
  .object({
    search: z.string().trim().max(500),
    kind: z.enum(['', ...kinds]),
    currency: z.enum(['', ...currencies]),
    category: z.union([z.literal(''), z.uuid()]),
    from: z.union([z.literal(''), z.iso.date()]),
    to: z.union([z.literal(''), z.iso.date()]),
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
  from: '',
  to: '',
  sort: 'newest',
}

export const pageSize = 20
