import { z } from 'zod'
import { supabase } from '@/lib/supabase'
import { deleteOwnedRecord, updateWithUndo } from '@/lib/undo-record'
import type { RegisterUndo } from '@/app/undo-context'
import type { Database, RecurringTransaction } from '@/lib/database.types'
import type { Transaction } from '@/features/transactions/transaction-domain'
import {
  saveTransaction,
  transactionKey,
} from '@/features/transactions/transaction-data'
import {
  exactAmount,
  exactBalance,
  checkSavingsError,
  type AccountValues,
  type TransferValues,
  type BudgetValues,
  type RecurringValues,
  type GoalValues,
  type SavingsMovementValues,
  type SavingsExpenseValues,
} from './finance-domain'

type Tables = Database['public']['Tables']
type FinanceTable =
  | 'accounts'
  | 'transfers'
  | 'budgets'
  | 'recurring_transactions'
  | 'savings_goals'
  | 'savings_movements'
type FinanceRow<T extends FinanceTable> = Tables[T]['Row']
const amountRows = z.array(
  z.object({
    id: z.uuid(),
    balance: z.string().regex(/^-?\d+$/),
    available: z.string().regex(/^-?\d+$/),
    reserved: z.string().regex(/^\d+$/),
  }),
)
const spendingRows = z.array(
  z.object({ id: z.uuid(), spent: z.string().regex(/^\d+$/) }),
)
const allocationRows = z.array(
  z.object({
    account_id: z.uuid(),
    goal_id: z.uuid().nullable(),
    reserved: z.string().regex(/^\d+$/),
  }),
)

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
  if (error.code === '23505')
    throw new Error('A record with the same details already exists.')
  if (error.code === '23503')
    throw new Error('This record is in use or has an invalid relationship.')
  if (error.code === '42501' || error.code === 'PGRST116')
    throw new Error('This record is unavailable. Refresh and try again.')
  throw new Error(fallback)
}

export const financeKey = (owner: string, table: FinanceTable) =>
  [...transactionKey(owner), 'finance', table] as const
export const balanceKey = (owner: string, to: string) =>
  [...financeKey(owner, 'accounts'), 'balances', to] as const
export const spendingKey = (owner: string, month: string) =>
  [...financeKey(owner, 'budgets'), 'spending', month] as const
export const savingsSnapshotKey = (owner: string, to: string) =>
  [...financeKey(owner, 'savings_movements'), 'snapshot', to] as const
export const savingsExpensesKey = (owner: string) =>
  [...transactionKey(owner), 'savings-expenses'] as const

export async function listFinance<T extends FinanceTable>(
  owner: string,
  table: T,
  signal: AbortSignal,
): Promise<FinanceRow<T>[]> {
  const rows: FinanceRow<T>[] = []
  const batch = 500
  for (let offset = 0; ; offset += batch) {
    const { data, error } = await database()
      .from(table as FinanceTable)
      .select('*')
      .eq('user_id', owner)
      .order('id')
      .range(offset, offset + batch - 1)
      .abortSignal(signal)
    checkError(error, 'Unable to load financial records.')
    if (!data) throw new Error('Unable to load financial records.')
    rows.push(...(data as unknown as FinanceRow<T>[]))
    if (data.length < batch) return rows
  }
}

async function persistedId(
  result: PromiseLike<{
    data: { id: string } | null
    error: { code?: string } | null
  }>,
) {
  const { data, error } = await result
  checkError(error, 'Unable to save financial record.')
  if (!data) throw new Error('Unable to save financial record.')
  return data.id
}
export async function deleteFinance(
  owner: string,
  table: FinanceTable,
  id: string,
  expected?: object,
) {
  const error = await deleteOwnedRecord(owner, table, id, expected)
  if (table === 'savings_goals' && error?.code === '23503')
    throw new Error('Goals with savings history cannot be deleted.')
  checkError(error, 'Unable to delete financial record.')
}
export function listAccounts(owner: string, signal: AbortSignal) {
  return listFinance(owner, 'accounts', signal)
}
export async function loadBalances(
  owner: string,
  to: string,
  signal: AbortSignal,
) {
  const { data, error } = await database()
    .rpc('account_balances', { p_owner: owner, p_to: to })
    .abortSignal(signal)
  checkError(error, 'Unable to load account balances.')
  const parsed = amountRows.safeParse(data)
  if (!parsed.success) throw new Error('Unable to load account balances.')
  return parsed.data
}
export async function loadSpending(
  owner: string,
  month: string,
  signal: AbortSignal,
) {
  const { data, error } = await database()
    .rpc('budget_snapshot', { p_owner: owner, p_month: month + '-01' })
    .abortSignal(signal)
  checkError(error, 'Unable to load budget spending.')
  const parsed = spendingRows.safeParse(data)
  if (!parsed.success) throw new Error('Unable to load budget spending.')
  return parsed.data
}
export async function loadSavingsSnapshot(
  owner: string,
  to: string,
  signal: AbortSignal,
) {
  const { data, error } = await database()
    .rpc('savings_snapshot', { p_owner: owner, p_to: to })
    .abortSignal(signal)
  checkError(error, 'Unable to load savings balances.')
  const parsed = allocationRows.safeParse(data)
  if (!parsed.success) throw new Error('Unable to load savings balances.')
  return parsed.data
}

export async function listSavingsExpenses(owner: string, signal: AbortSignal) {
  const rows: Transaction[] = []
  const batch = 500
  for (let offset = 0; ; offset += batch) {
    const { data, error } = await database()
      .from('transactions')
      .select('*')
      .eq('user_id', owner)
      .eq('from_savings', true)
      .order('id')
      .range(offset, offset + batch - 1)
      .abortSignal(signal)
    checkError(error, 'Unable to load savings expenses.')
    if (!data) throw new Error('Unable to load savings expenses.')
    rows.push(...data)
    if (data.length < batch) return rows
  }
}
export function saveAccount(
  owner: string,
  values: AccountValues,
  id?: string,
  undo?: RegisterUndo,
) {
  const { opening, ...fields } = values
  const record: Tables['accounts']['Insert'] = {
    ...fields,
    opening_balance_minor: exactBalance(opening),
  }
  if (id && undo)
    return updateWithUndo(owner, 'accounts', id, record, undo, checkError)
  const relation = database().from('accounts')
  return persistedId(
    (id
      ? relation.update(record).eq('user_id', owner).eq('id', id)
      : relation.insert({ ...record, user_id: owner })
    )
      .select('id')
      .single(),
  )
}
export function saveTransfer(
  owner: string,
  values: TransferValues,
  id?: string,
  undo?: RegisterUndo,
) {
  const { amount, ...fields } = values
  const record: Tables['transfers']['Insert'] = {
    ...fields,
    amount_minor: exactAmount(amount),
  }
  if (id && undo)
    return updateWithUndo(owner, 'transfers', id, record, undo, checkError)
  const relation = database().from('transfers')
  return persistedId(
    (id
      ? relation.update(record).eq('user_id', owner).eq('id', id)
      : relation.insert({ ...record, user_id: owner })
    )
      .select('id')
      .single(),
  )
}
export function saveSavingsMovement(
  owner: string,
  values: SavingsMovementValues,
  id?: string,
  undo?: RegisterUndo,
) {
  const { amount, goal_id, ...fields } = values
  const record: Tables['savings_movements']['Insert'] = {
    ...fields,
    goal_id: goal_id || null,
    amount_minor: exactAmount(amount),
  }
  if (id && undo)
    return updateWithUndo(
      owner,
      'savings_movements',
      id,
      record,
      undo,
      checkError,
    )
  const relation = database().from('savings_movements')
  return persistedId(
    (id
      ? relation.update(record).eq('user_id', owner).eq('id', id)
      : relation.insert({ ...record, user_id: owner })
    )
      .select('id')
      .single(),
  )
}

export function saveSavingsExpense(
  owner: string,
  values: SavingsExpenseValues,
  id?: string,
  undo?: RegisterUndo,
) {
  const { goal_id, ...transaction } = values
  return saveTransaction(
    owner,
    transaction,
    id,
    {
      from_savings: true,
      savings_goal_id: goal_id || null,
    },
    ...(undo ? ([undo] as const) : []),
  )
}
export function saveBudget(
  owner: string,
  values: BudgetValues,
  id?: string,
  undo?: RegisterUndo,
) {
  const { amount, month, ...fields } = values
  const record: Tables['budgets']['Insert'] = {
    ...fields,
    kind: 'expense',
    month: month + '-01',
    limit_minor: exactAmount(amount),
  }
  if (id && undo)
    return updateWithUndo(owner, 'budgets', id, record, undo, checkError)
  const relation = database().from('budgets')
  return persistedId(
    (id
      ? relation.update(record).eq('user_id', owner).eq('id', id)
      : relation.insert({ ...record, user_id: owner })
    )
      .select('id')
      .single(),
  )
}
export async function saveRecurring(
  owner: string,
  values: RecurringValues,
  template?: RecurringTransaction,
  undo?: RegisterUndo,
) {
  const { amount, account_id, ...fields } = values
  if (!account_id) throw new Error('Select an account.')
  const anchor_day =
    template?.next_due_date === values.next_due_date &&
    template.frequency === values.frequency
      ? template.anchor_day
      : Number(values.next_due_date.slice(8, 10))
  const record = {
    ...fields,
    account_id,
    amount_minor: exactAmount(amount),
    anchor_day,
  }
  if (!template)
    return persistedId(
      database()
        .from('recurring_transactions')
        .insert({ ...record, user_id: owner })
        .select('id')
        .single(),
    )
  if (undo)
    return updateWithUndo(
      owner,
      'recurring_transactions',
      template.id,
      record,
      undo,
      checkError,
      template.next_due_date,
    )
  const { data, error } = await database()
    .from('recurring_transactions')
    .update(record)
    .eq('user_id', owner)
    .eq('id', template.id)
    .eq('next_due_date', template.next_due_date)
    .select('id')
    .single()
  checkError(error, 'Unable to save financial record.')
  if (!data) throw new Error('Unable to save financial record.')
  return data.id
}
export async function setRecurringActive(
  owner: string,
  id: string,
  active: boolean,
  undo?: RegisterUndo,
) {
  if (undo) {
    await updateWithUndo(
      owner,
      'recurring_transactions',
      id,
      { active },
      undo,
      checkError,
    )
    return
  }
  const { error } = await database()
    .from('recurring_transactions')
    .update({ active })
    .eq('user_id', owner)
    .eq('id', id)
    .select('id')
    .single()
  checkError(error, 'Unable to save financial record.')
}
export async function generateRecurring(
  owner: string,
  through: string,
  templateId?: string,
) {
  const { data, error } = await database().rpc('generate_due_transactions', {
    p_owner: owner,
    p_through: through,
    p_template: templateId ?? null,
  })
  checkError(error, 'Unable to generate recurring transactions.')
  const parsed = z
    .object({
      generated: z.number().int().nonnegative(),
      remaining: z.boolean(),
    })
    .safeParse(data)
  if (!parsed.success)
    throw new Error('Unable to generate recurring transactions.')
  return parsed.data
}
export function saveGoal(
  owner: string,
  values: GoalValues,
  id?: string,
  undo?: RegisterUndo,
) {
  const { target, target_date, ...fields } = values
  const record = {
    ...fields,
    target_date: target_date || null,
    target_minor: exactAmount(target),
  }
  if (id && undo)
    return updateWithUndo(owner, 'savings_goals', id, record, undo, checkError)
  const relation = database().from('savings_goals')
  return persistedId(
    (id
      ? relation.update(record).eq('user_id', owner).eq('id', id)
      : relation.insert({ ...record, saved_minor: 0, user_id: owner })
    )
      .select('id')
      .single(),
  )
}
