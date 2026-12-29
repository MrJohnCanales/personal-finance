import { supabase } from '@/lib/supabase'
import type { Database } from '@/lib/database.types'
import type { RegisterUndo } from '@/app/undo-context'
import type { Message } from '@/lib/i18n'

export type UndoTable = Exclude<keyof Database['public']['Tables'], 'profiles'>
type Update = Database['public']['Tables'][UndoTable]['Update']
type DatabaseError = { code?: string; message?: string } | null

export const undoRecordKey = (table: UndoTable, id: string) => `${table}:${id}`

const recordLabels = {
  transactions: 'Transaction',
  categories: 'Category',
  accounts: 'Financial account',
  transfers: 'Transfer',
  budgets: 'Budget',
  recurring_transactions: 'Recurring transaction',
  savings_goals: 'Savings goal',
  savings_movements: 'Savings movement',
} satisfies Record<UndoTable, Message>

export function undoRecordContext(table: UndoTable, record: object) {
  const fields: Record<string, unknown> = Object.fromEntries(
    Object.entries(record),
  )
  const detail = [fields.name, fields.description].find(
    (value): value is string =>
      typeof value === 'string' && Boolean(value.trim()),
  )
  const date = [
    fields.transaction_date,
    fields.transfer_date,
    fields.movement_date,
    fields.month,
    fields.next_due_date,
  ].find((value): value is string => typeof value === 'string')
  return { label: recordLabels[table], detail, date }
}

function database() {
  if (!supabase) throw new Error('Supabase configuration is required.')
  return supabase
}

function recordVersion(record: object) {
  if (!('undo_version' in record) || typeof record.undo_version !== 'string')
    throw new Error('Record version unavailable. Refresh and try again.')
  return record.undo_version
}

export async function deleteOwnedRecord(
  owner: string,
  table: UndoTable,
  id: string,
  expected?: object,
) {
  let query = database().from(table).delete().eq('user_id', owner).eq('id', id)
  if (expected) {
    query = query.eq('undo_version', recordVersion(expected))
  }
  const { error } = await query.select('id').single()
  return error
}

export async function updateWithUndo(
  owner: string,
  table: UndoTable,
  id: string,
  patch: Update,
  registerUndo: RegisterUndo,
  checkError: (error: DatabaseError, fallback: string) => void,
  expectedDueDate?: string,
) {
  const relation = database().from(table)
  const previous = await relation
    .select('*')
    .eq('user_id', owner)
    .eq('id', id)
    .single()
  checkError(previous.error, 'Unable to save financial record.')
  if (!previous.data)
    throw new Error('This record is unavailable. Refresh and try again.')
  if (
    expectedDueDate !== undefined &&
    (!('next_due_date' in previous.data) ||
      previous.data.next_due_date !== expectedDueDate)
  )
    throw new Error('This record changed. Refresh and try again.')
  const before = previous.data
  const update = relation
    .update(patch)
    .eq('user_id', owner)
    .eq('id', id)
    .eq('undo_version', recordVersion(before))
  const result = await update.select('*').single()
  checkError(result.error, 'Unable to save financial record.')
  if (!result.data)
    throw new Error('This record changed. Refresh and try again.')
  const after = result.data
  const afterValues = Object.fromEntries(Object.entries(after))
  const restore = Object.fromEntries(
    Object.entries(before).filter(
      ([key, value]) =>
        key !== 'id' &&
        key !== 'user_id' &&
        key !== 'undo_version' &&
        afterValues[key] !== value,
    ),
  ) as Update
  // Historical unassigned records and exchange-rate backfills cannot be restored
  // to an invalid legacy state under current database constraints.
  const legacyAssignment =
    'account_id' in before &&
    before.account_id === null &&
    'account_id' in after &&
    after.account_id !== null
  const legacyRate =
    'exchange_rate' in before &&
    before.exchange_rate === null &&
    'exchange_rate' in after &&
    after.exchange_rate !== null
  if (Object.keys(restore).length && !legacyAssignment && !legacyRate) {
    registerUndo({
      key: undoRecordKey(table, id),
      ...undoRecordContext(table, after),
      run: async () => {
        const undo = database()
          .from(table)
          .update(restore)
          .eq('user_id', owner)
          .eq('id', id)
          .eq('undo_version', recordVersion(after))
        const reversed = await undo.select('id').maybeSingle()
        checkError(reversed.error, 'Unable to undo changes.')
        if (!reversed.data)
          throw new Error(
            'This record changed after saving. Undo is unavailable.',
          )
      },
    })
  }
  return after.id
}
