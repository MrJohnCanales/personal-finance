import { supabase } from '@/lib/supabase'
import { transactionKey } from '@/features/transactions/transaction-data'
import {
  previousRange,
  reportSchema,
  type ReportSelection,
} from './report-domain'

export const reportKey = (owner: string, selection: ReportSelection) =>
  [...transactionKey(owner), 'report', selection] as const

export async function loadReport(
  owner: string,
  selection: ReportSelection,
  signal: AbortSignal,
) {
  if (!supabase) throw new Error('Supabase configuration is required.')
  const previous = previousRange(selection.range, selection.period)
  const { data, error } = await supabase
    .rpc('consolidated_report_snapshot', {
      p_owner: owner,
      p_currency: selection.currency,
      p_from: selection.range.from,
      p_to: selection.range.to,
      p_previous_from: previous?.from ?? null,
      p_previous_to: previous?.to ?? null,
      p_granularity: selection.granularity,
    })
    .abortSignal(signal)
  if (error)
    throw new Error(
      error.message === 'Set an exchange rate in Settings.'
        ? error.message
        : 'Unable to load your report.',
    )
  const result = reportSchema.safeParse(data)
  if (
    !result.success ||
    (selection.currency !== null &&
      result.data.currency !== selection.currency) ||
    result.data.granularity !== selection.granularity
  )
    throw new Error('Unable to read report data.')
  return result.data
}
