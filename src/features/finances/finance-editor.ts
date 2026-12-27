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

export function useFinanceEditor<Row extends { id: string }, Values>(
  owner: string,
  table: FinanceTable,
  save: (values: Values, record?: Row) => Promise<unknown>,
) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Row | null>(null)
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: transactionKey(owner) })
  const mutation = useMutation({
    mutationFn: (values: Values) =>
      save(values, editing && editing !== 'new' ? editing : undefined),
    onSuccess: async () => {
      await refresh()
      setEditing(null)
    },
  })
  const removal = useMutation({
    mutationFn: (id: string) => deleteFinance(owner, table, id),
    onSuccess: async () => {
      await refresh()
      setDeleting(null)
    },
  })
  return {
    editing,
    deleting,
    mutation,
    removal,
    add: () => {
      mutation.reset()
      setEditing('new')
      setDeleting(null)
    },
    edit: (record: Row) => {
      mutation.reset()
      setEditing(record)
      setDeleting(null)
    },
    requestDelete: (record: Row) => {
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
