import { supabase } from '@/lib/supabase'
import { transactionKey } from '@/features/transactions/transaction-data'
import { snapshotSchema, type DateRange } from './dashboard-domain'

export const dashboardKey = (owner: string, range: DateRange) =>
  [...transactionKey(owner), 'dashboard', range] as const

export async function loadDashboard(
  owner: string,
  range: DateRange,
  signal: AbortSignal,
) {
  if (!supabase) throw new Error('Supabase configuration is required.')
  const { data, error } = await supabase
    .rpc('consolidated_dashboard_snapshot', {
      p_owner: owner,
      p_from: range.from,
      p_to: range.to,
    })
    .abortSignal(signal)
  if (error)
    throw new Error(
      error.message === 'Set an exchange rate in Settings.'
        ? error.message
        : 'Unable to load your dashboard.',
    )
  const result = snapshotSchema.safeParse(data)
  if (!result.success) throw new Error('Unable to read dashboard data.')
  return result.data
}
