import { useQueryClient } from '@tanstack/react-query'
import {
  categoryKey,
  transactionKey,
} from '@/features/transactions/transaction-data'
import {
  undoRecordContext,
  undoRecordKey,
  type UndoTable,
} from '@/lib/undo-record'
import { useUndoActions, type RegisterUndo } from './undo-context'

export function useRecordUndo(owner: string) {
  const actions = useUndoActions()
  const client = useQueryClient()
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: transactionKey(owner) }),
      client.invalidateQueries({ queryKey: categoryKey(owner) }),
    ])
  const register: RegisterUndo | undefined = actions
    ? (operation) =>
        actions.registerUndo({
          ...operation,
          run: async () => {
            try {
              await operation.run()
            } finally {
              await refresh()
            }
          },
        })
    : undefined
  const scheduleDelete = (
    table: UndoTable,
    record: { id: string },
    run: () => Promise<void>,
  ) =>
    actions?.scheduleDelete({
      key: undoRecordKey(table, record.id),
      ...undoRecordContext(table, record),
      run: async () => {
        try {
          await run()
        } finally {
          await refresh()
        }
      },
    })
  return { register, scheduleDelete }
}
