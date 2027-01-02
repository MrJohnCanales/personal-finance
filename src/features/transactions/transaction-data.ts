import { parseExchangeRate } from '@/lib/exchange-rate'
import { supabase } from '@/lib/supabase'
import { deleteOwnedRecord, updateWithUndo } from '@/lib/undo-record'
import type { RegisterUndo } from '@/app/undo-context'
import { checkSavingsError } from '@/features/finances/finance-domain'
import {
  pageSize,
  parseMinorUnits,
  type CategoryValues,
  type Filters,
  type TransactionValues,
  type Category,
} from './transaction-domain'

function database() {
  if (!supabase) throw new Error('Supabase configuration is required.')
  return supabase
}

function checkError(
  error: { code?: string; message?: string } | null,
  fallback: string,
) {
  if (!error) return
  checkSavingsError(error)
  if (
    error.code === '23514' &&
    error.message === 'Set an exchange rate in Settings.'
  )
    throw new Error(error.message)
  if (error.code === '23505')
    throw new Error('A category with this name and type already exists.')
  if (error.code === '23503')
    throw new Error(
      'This category is in use or no longer available. Check related records.',
    )
  if (error.code === '42501' || error.code === 'PGRST116')
    throw new Error('This record is unavailable. Refresh and try again.')
  throw new Error(fallback)
}

export async function listCategories(owner: string, signal: AbortSignal) {
  const categories: Category[] = []
  const batchSize = 500
  for (let offset = 0; ; offset += batchSize) {
    const { data, error } = await database()
      .from('categories')
      .select('*')
      .eq('user_id', owner)
      .order('name')
      .order('id')
      .range(offset, offset + batchSize - 1)
      .abortSignal(signal)
    checkError(error, 'Unable to load categories.')
    if (!data) throw new Error('Unable to load categories.')
    categories.push(...data)
    if (data.length < batchSize) return categories
  }
}

export async function saveCategory(
  owner: string,
  values: CategoryValues,
  id?: string,
  undo?: RegisterUndo,
) {
  if (id && undo)
    return updateWithUndo(owner, 'categories', id, values, undo, checkError)
  const table = database().from('categories')
  const query = id
    ? table.update(values).eq('user_id', owner).eq('id', id)
    : table.insert({ ...values, user_id: owner })
  const { data, error } = await query.select('id').single()
  checkError(error, 'Unable to save category.')
  if (!data) throw new Error('Unable to save category.')
  return data.id
}

export async function deleteCategory(
  owner: string,
  id: string,
  expected?: Category,
) {
  const error = await deleteOwnedRecord(owner, 'categories', id, expected)
  checkError(error, 'Unable to delete category.')
}

export async function listTransactions(
  owner: string,
  filters: Filters,
  page: number,
  signal: AbortSignal,
) {
  let query = database()
    .from('transactions')
    .select('*', { count: 'exact' })
    .eq('user_id', owner)
  if (filters.kind) query = query.eq('kind', filters.kind)
  if (filters.currency) query = query.eq('currency', filters.currency)
  if (filters.category) query = query.eq('category_id', filters.category)
  if (filters.account === 'unassigned') query = query.is('account_id', null)
  else if (filters.account) query = query.eq('account_id', filters.account)
  if (filters.from) query = query.gte('transaction_date', filters.from)
  if (filters.to) query = query.lte('transaction_date', filters.to)
  if (filters.search.trim()) {
    const pattern = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    query = query.regexIMatch('description', pattern)
  }
  // Different currencies have no common monetary ordering.
  if (filters.sort === 'highest' || filters.sort === 'lowest') {
    query = query
      .order('currency')
      .order('amount_minor', { ascending: filters.sort === 'lowest' })
  }
  query = query
    .order('transaction_date', { ascending: filters.sort === 'oldest' })
    .order('id')
  const { data, count, error } = await query
    .range(page * pageSize, (page + 1) * pageSize - 1)
    .abortSignal(signal)
  checkError(error, 'Unable to load transactions.')
  if (!data || count === null) throw new Error('Unable to load transactions.')
  return { rows: data, count }
}

export async function saveTransaction(
  owner: string,
  values: TransactionValues,
  id?: string,
  funding?:
    | { from_savings: true; savings_goal_id: string | null }
    | { from_savings: false; savings_goal_id: null },
  undo?: RegisterUndo,
) {
  const { amount, account_id, exchange_rate, ...fields } = values
  if (!account_id) throw new Error('Select an account.')
  const amount_minor = parseMinorUnits(amount)
  if (amount_minor === null) throw new Error('Enter a valid amount.')
  const rate = exchange_rate?.trim()
    ? parseExchangeRate(exchange_rate, 'es')
    : null
  if (exchange_rate?.trim() && rate === null)
    throw new Error(
      'Enter a positive exchange rate with up to four decimal places.',
    )
  const record = {
    ...fields,
    amount_minor,
    ...(rate !== null ? { exchange_rate: rate } : {}),
    account_id,
    ...funding,
  }
  if (id && undo)
    return updateWithUndo(owner, 'transactions', id, record, undo, checkError)
  const table = database().from('transactions')
  const query = id
    ? table.update(record).eq('user_id', owner).eq('id', id)
    : table.insert({ ...record, user_id: owner })
  const { data, error } = await query.select('id').single()
  checkError(error, 'Unable to save transaction.')
  if (!data) throw new Error('Unable to save transaction.')
  return data.id
}

export async function deleteTransaction(
  owner: string,
  id: string,
  expected?: object,
) {
  const error = await deleteOwnedRecord(owner, 'transactions', id, expected)
  checkError(error, 'Unable to delete transaction.')
}

export const categoryKey = (owner: string) => ['categories', owner] as const
export const transactionKey = (owner: string) =>
  ['transactions', owner] as const
