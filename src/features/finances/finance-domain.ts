import { z } from 'zod'
import { normalizeDecimalInput, parseMinorUnits } from '@/lib/money'
import type { Language } from '@/lib/i18n'
import { createTransactionSchema } from '@/features/transactions/transaction-domain'

export const accountKinds = ['cash', 'bank', 'credit', 'other'] as const
export const frequencies = ['weekly', 'monthly'] as const
const currency = z.enum(['NIO', 'USD'])
const name = z
  .string()
  .trim()
  .min(1, 'Enter a name.')
  .max(80, 'Use at most 80 characters.')
const description = z.string().trim().max(500, 'Use at most 500 characters.')
const amountMessage =
  'Enter a positive amount with up to two decimal places within the supported range.'

export function parseBalance(value: string): number | null {
  const trimmed = value.trim()
  if (/^0+(?:\.0{1,2})?$/.test(trimmed) || /^-0+(?:\.0{1,2})?$/.test(trimmed))
    return 0
  const negative = trimmed.startsWith('-')
  const amount = parseMinorUnits(negative ? trimmed.slice(1) : trimmed)
  return amount === null ? null : negative ? -amount : amount
}

function positive(language: Language) {
  return z
    .string()
    .transform((value) => normalizeDecimalInput(value, language))
    .refine((value) => parseMinorUnits(value) !== null, amountMessage)
}

function balance(language: Language, allowNegative: boolean) {
  return z
    .string()
    .transform((value) => {
      const trimmed = value.trim()
      return trimmed.startsWith('-')
        ? '-' + normalizeDecimalInput(trimmed.slice(1), language)
        : normalizeDecimalInput(trimmed, language)
    })
    .refine((value) => {
      const parsed = parseBalance(value)
      return parsed !== null && (allowNegative || parsed >= 0)
    }, 'Enter a valid amount.')
}

export function accountSchema(language: Language) {
  return z.object({
    name,
    kind: z.enum(accountKinds),
    currency,
    opening: balance(language, true),
  })
}
export type AccountValues = z.infer<ReturnType<typeof accountSchema>>

export function transferSchema(language: Language) {
  return z
    .object({
      from_account_id: z.uuid('Select an account.'),
      to_account_id: z.uuid('Select an account.'),
      currency,
      amount: positive(language),
      transfer_date: z.iso.date('Enter a valid date.'),
      description,
    })
    .refine((values) => values.from_account_id !== values.to_account_id, {
      path: ['to_account_id'],
      message: 'Choose different accounts.',
    })
}
export type TransferValues = z.infer<ReturnType<typeof transferSchema>>

export function budgetSchema(language: Language) {
  return z.object({
    category_id: z.uuid('Select a category.'),
    currency,
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Enter a valid month.'),
    amount: positive(language),
  })
}
export type BudgetValues = z.infer<ReturnType<typeof budgetSchema>>

export function recurringSchema(language: Language) {
  return createTransactionSchema(language)
    .omit({ exchange_rate: true })
    .omit({ transaction_date: true })
    .extend({
      frequency: z.enum(frequencies),
      next_due_date: z.iso.date('Enter a valid date.'),
      active: z.boolean(),
    })
}
export type RecurringValues = z.infer<ReturnType<typeof recurringSchema>>

export function goalSchema(language: Language) {
  return z.object({
    name,
    currency,
    target: positive(language),
    saved: balance(language, false),
    target_date: z.union([z.literal(''), z.iso.date('Enter a valid date.')]),
  })
}
export type GoalValues = z.infer<ReturnType<typeof goalSchema>>

export function exactAmount(value: string): number {
  const amount = parseMinorUnits(value)
  if (amount === null) throw new Error('Enter a valid amount.')
  return amount
}

export function exactBalance(value: string): number {
  const parsed = parseBalance(value)
  if (parsed === null) throw new Error('Enter a valid amount.')
  return parsed
}

export function progressWidth(value: bigint, target: bigint) {
  const capped = value < 0n ? 0n : value > target ? target : value
  return target > 0n ? `${Number((capped * 10000n) / target) / 100}%` : '0%'
}
