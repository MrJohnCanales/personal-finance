import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { transactionKey } from '@/features/transactions/transaction-data'
import { deleteFinance } from './finance-data'

type FinanceTable =
  | 'accounts'
  | 'transfers'
  | 'budgets'
  | 'recurring_transactions'
  | 'savings_goals'
  | 'savings_movements'

export function useFinanceEditor<Row extends { id: string }, Values>(
  owner: string,
  table: FinanceTable,
  save: (values: Values, record?: Row) => Promise<unknown>,
  initialEditing: Row | 'new' | null = null,
) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<Row | 'new' | null>(initialEditing)
  const [deleting, setDeleting] = useState<Row | null>(null)
  const [feedback, setFeedback] = useState<
    'Changes saved.' | 'Record deleted.' | null
  >(null)
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: transactionKey(owner) })
  const mutation = useMutation({
    mutationFn: (values: Values) =>
      save(values, editing && editing !== 'new' ? editing : undefined),
    onSuccess: async () => {
      await refresh()
      setEditing(null)
      setFeedback('Changes saved.')
    },
  })
  const removal = useMutation({
    mutationFn: (id: string) => deleteFinance(owner, table, id),
    onSuccess: async () => {
      await refresh()
      setDeleting(null)
      setFeedback('Record deleted.')
    },
  })
  return {
    editing,
    deleting,
    feedback,
    clearFeedback: () => setFeedback(null),
    mutation,
    removal,
    add: () => {
      setFeedback(null)
      mutation.reset()
      setEditing('new')
      setDeleting(null)
    },
    edit: (record: Row) => {
      setFeedback(null)
      mutation.reset()
      setEditing(record)
      setDeleting(null)
    },
    requestDelete: (record: Row) => {
      setFeedback(null)
      removal.reset()
      setDeleting(record)
      setEditing(null)
    },
    cancel: () => {
      setEditing(null)
      setDeleting(null)
    },
  }
}
