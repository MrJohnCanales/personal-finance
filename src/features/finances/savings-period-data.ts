import { supabase } from '@/lib/supabase'
import { transactionKey } from '@/features/transactions/transaction-data'
import {
  savingsPeriodSchema,
  type SavingsPeriodSelection,
} from './savings-period-domain'

export const savingsPeriodKey = (
  owner: string,
  selection: SavingsPeriodSelection,
) => [...transactionKey(owner), 'savings-period', selection] as const

export async function loadSavingsPeriod(
  owner: string,
  selection: SavingsPeriodSelection,
  signal: AbortSignal,
) {
  if (!supabase) throw new Error('Supabase configuration is required.')
  const { data, error } = await supabase
    .rpc('savings_period_snapshot', {
      p_owner: owner,
      p_from: selection.range.from,
      p_to: selection.range.to,
      p_previous_from: selection.previous?.from ?? null,
      p_previous_to: selection.previous?.to ?? null,
      p_granularity: selection.granularity,
    })
    .abortSignal(signal)
  if (error) throw new Error('Unable to load savings report.')
  const result = savingsPeriodSchema.safeParse(data)
  if (
    !result.success ||
    Boolean(result.data.previous) !== Boolean(selection.previous) ||
    (!selection.granularity && result.data.trend.length)
  )
    throw new Error('Unable to read savings report data.')
  return result.data
}
