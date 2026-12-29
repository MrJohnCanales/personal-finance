import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useOutletContext, useSearchParams } from 'react-router'
import { PiggyBank } from 'lucide-react'
import { useLocale } from '@/app/locale-context'
import { useRecordUndo } from '@/app/use-record-undo'
import { Card } from '@/components/ui/card'
import { DetailSection } from '@/components/ui/detail-section'
import { Button, ErrorNotice } from '@/components/ui/form-controls'
import { TransactionForm } from '@/features/transactions/transaction-form'
import {
  categoryKey,
  listCategories,
  deleteTransaction,
  transactionKey,
} from '@/features/transactions/transaction-data'
import type { Transaction } from '@/features/transactions/transaction-domain'
import type { SavingsGoal, SavingsMovement } from '@/lib/database.types'
import { localToday } from '@/lib/financial-period'
import {
  financeKey,
  balanceKey,
  savingsSnapshotKey,
  savingsExpensesKey,
  listAccounts,
  listFinance,
  listSavingsExpenses,
  loadBalances,
  loadSavingsSnapshot,
  saveGoal,
  saveSavingsMovement,
} from './finance-data'
import {
  type GoalValues,
  type SavingsMovementValues,
  reservedAmount,
} from './finance-domain'
import { useFinanceEditor } from './finance-editor'
import { GoalForm, SavingsGoals } from './goals-page'
import { SavingsMovementForm } from './savings-movement-form'
import {
  DeleteConfirmation,
  EmptyRecords,
  LoadingRecords,
  RecordActions,
  RecordFeedback,
  SectionHeading,
} from './finance-ui'

type HistoryRow =
  | { type: 'movement'; record: SavingsMovement; date: string }
  | { type: 'expense'; record: Transaction; date: string }

const historyPageSize = 20

export function SavingsPage() {
  const state: unknown = useLocation().state
  const shortcut =
    state &&
    typeof state === 'object' &&
    'savingsShortcut' in state &&
    typeof state.savingsShortcut === 'string'
      ? state.savingsShortcut
      : 'default'
  return <SavingsManager key={shortcut} />
}

function SavingsManager() {
  const owner = useOutletContext<string>()
  const location = useLocation()
  const { t, money, date, number } = useLocale()
  const queryClient = useQueryClient()
  const { scheduleDelete } = useRecordUndo(owner)
  const today = localToday()
  const [params, setParams] = useSearchParams()
  const initialOperation = params.get('operation')
  const [movementKind, setMovementKind] = useState<
    SavingsMovementValues['kind']
  >(initialOperation === 'withdrawal' ? 'withdrawal' : 'contribution')
  const [initialGoal, setInitialGoal] = useState<string>()
  const [initialAccount, setInitialAccount] = useState<string | undefined>(
    params.get('account') ?? undefined,
  )
  const [expenseEditing, setExpenseEditing] = useState<
    Transaction | 'new' | null
  >(initialOperation === 'expense' ? 'new' : null)
  const [expenseDeleting, setExpenseDeleting] = useState<Transaction | null>(
    null,
  )
  const [expenseFeedback, setExpenseFeedback] = useState<
    'Changes saved.' | 'Record deleted.' | null
  >(null)
  const [page, setPage] = useState(0)

  const accounts = useQuery({
    queryKey: financeKey(owner, 'accounts'),
    queryFn: ({ signal }) => listAccounts(owner, signal),
  })
  const balances = useQuery({
    queryKey: balanceKey(owner, today),
    queryFn: ({ signal }) => loadBalances(owner, today, signal),
  })
  const allocations = useQuery({
    queryKey: savingsSnapshotKey(owner, today),
    queryFn: ({ signal }) => loadSavingsSnapshot(owner, today, signal),
  })
  const goals = useQuery({
    queryKey: financeKey(owner, 'savings_goals'),
    queryFn: ({ signal }) => listFinance(owner, 'savings_goals', signal),
  })
  const movements = useQuery({
    queryKey: financeKey(owner, 'savings_movements'),
    queryFn: ({ signal }) => listFinance(owner, 'savings_movements', signal),
  })
  const expenses = useQuery({
    queryKey: savingsExpensesKey(owner),
    queryFn: ({ signal }) => listSavingsExpenses(owner, signal),
  })
  const categories = useQuery({
    queryKey: categoryKey(owner),
    queryFn: ({ signal }) => listCategories(owner, signal),
  })
  const movementEditor = useFinanceEditor<
    SavingsMovement,
    SavingsMovementValues
  >(
    owner,
    'savings_movements',
    (values, record, undo) =>
      saveSavingsMovement(
        owner,
        values,
        record?.id,
        ...(undo ? ([undo] as const) : []),
      ),
    initialOperation === 'contribution' || initialOperation === 'withdrawal'
      ? 'new'
      : null,
  )
  const goalEditor = useFinanceEditor<SavingsGoal, GoalValues>(
    owner,
    'savings_goals',
    (values, record, undo) =>
      saveGoal(owner, values, record?.id, ...(undo ? ([undo] as const) : [])),
  )
  const removeExpense = useMutation({
    mutationFn: (id: string) => deleteTransaction(owner, id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: transactionKey(owner) })
      setExpenseDeleting(null)
      setExpenseFeedback('Record deleted.')
    },
  })
  useEffect(() => {
    if (params.has('operation') && !movementEditor.editing && !expenseEditing) {
      const next = new URLSearchParams(params)
      next.delete('operation')
      next.delete('account')
      setParams(next, { replace: true, state: location.state })
    }
  }, [
    params,
    setParams,
    movementEditor.editing,
    expenseEditing,
    location.state,
  ])

  const queries = [
    accounts,
    balances,
    allocations,
    goals,
    movements,
    expenses,
    categories,
  ]
  if (queries.some((query) => query.isPending)) return <LoadingRecords />
  const failed = queries.find((query) => query.isError)
  if (failed?.error)
    return (
      <ErrorNotice
        message={failed.error.message}
        retry={() => void failed.refetch()}
      />
    )
  const accountRows = accounts.data ?? []
  const balanceRows = balances.data ?? []
  const allocationRows = allocations.data ?? []
  const goalRows = goals.data ?? []
  const categoryRows = categories.data ?? []
  const busy = Boolean(
    movementEditor.editing ||
    movementEditor.deleting ||
    goalEditor.editing ||
    goalEditor.deleting ||
    expenseEditing ||
    expenseDeleting,
  )
  const clearFeedback = () => {
    movementEditor.clearFeedback()
    goalEditor.clearFeedback()
    setExpenseFeedback(null)
  }
  const startGoalContribution = (goal: SavingsGoal) => {
    clearFeedback()
    setMovementKind('contribution')
    setInitialGoal(goal.id)
    setInitialAccount(undefined)
    movementEditor.add()
  }
  const accountName = (id: string | null) =>
    accountRows.find((account) => account.id === id)?.name ??
    t('Financial account')
  const goalName = (id: string | null) =>
    goalRows.find((goal) => goal.id === id)?.name ?? t('General savings')
  const history: HistoryRow[] = [
    ...(movements.data ?? []).map((record): HistoryRow => ({
      type: 'movement',
      record,
      date: record.movement_date,
    })),
    ...(expenses.data ?? []).map((record): HistoryRow => ({
      type: 'expense',
      record,
      date: record.transaction_date,
    })),
  ].sort(
    (a, b) =>
      b.date.localeCompare(a.date) || a.record.id.localeCompare(b.record.id),
  )
  const lastPage = Math.max(0, Math.ceil(history.length / historyPageSize) - 1)
  const currentPage = Math.min(page, lastPage)

  return (
    <div className="space-y-6">
      <section className="space-y-3" aria-labelledby="savings-balances">
        <h2 id="savings-balances" className="text-xl font-semibold">
          {t('Savings')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t(
            'Reserve money from your accounts, release it for spending, or pay directly from savings.',
          )}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {(['NIO', 'USD'] as const)
            .filter((currency) =>
              accountRows.some((account) => account.currency === currency),
            )
            .map((currency) => {
              const matching = accountRows.filter(
                (account) => account.currency === currency,
              )
              const rows = allocationRows.filter((allocation) =>
                matching.some(
                  (account) => account.id === allocation.account_id,
                ),
              )
              const general = reservedAmount(rows, null)
              const total = rows.reduce(
                (sum, row) => sum + BigInt(row.reserved),
                0n,
              )
              const available = balanceRows
                .filter((balance) =>
                  matching.some((account) => account.id === balance.id),
                )
                .reduce((sum, balance) => sum + BigInt(balance.available), 0n)
              return (
                <Card key={currency} className="min-w-0 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-muted-foreground">
                      {t('Reserved savings')} ({currency})
                    </span>
                    <PiggyBank
                      className="shrink-0 text-primary"
                      size={22}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="break-all text-2xl font-bold tabular-nums">
                    {money(total, currency)}
                  </p>
                  <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-sm">
                    <div>
                      <dt className="text-muted-foreground">
                        {t('General savings')}
                      </dt>
                      <dd className="break-all font-semibold">
                        {money(general, currency)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">
                        {t('Savings goals')}
                      </dt>
                      <dd className="break-all font-semibold">
                        {money(total - general, currency)}
                      </dd>
                    </div>
                    <div className="col-span-2 flex flex-wrap items-baseline justify-between gap-2">
                      <dt className="text-muted-foreground">
                        {t('Available balance')}
                      </dt>
                      <dd className="break-all font-semibold">
                        {money(available, currency)}
                      </dd>
                    </div>
                  </dl>
                  <DetailSection
                    title={`${t('Savings by account')} (${currency})`}
                  >
                    <ul className="space-y-2 text-sm">
                      {matching.map((account) => (
                        <li
                          key={account.id}
                          className="flex flex-wrap justify-between gap-2"
                        >
                          <span className="min-w-0 break-words">
                            {account.name}
                          </span>
                          <span className="break-all font-medium">
                            {money(
                              rows
                                .filter((row) => row.account_id === account.id)
                                .reduce(
                                  (sum, row) => sum + BigInt(row.reserved),
                                  0n,
                                ),
                              currency,
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </DetailSection>
                </Card>
              )
            })}
        </div>
      </section>
      <RecordFeedback
        message={
          movementEditor.feedback ?? goalEditor.feedback ?? expenseFeedback
        }
      />

      {movementEditor.editing && (
        <SavingsMovementForm
          key={
            movementEditor.editing === 'new' ? 'new' : movementEditor.editing.id
          }
          record={
            movementEditor.editing === 'new'
              ? undefined
              : movementEditor.editing
          }
          kind={movementKind}
          accounts={accountRows}
          goals={goalRows}
          allocations={allocationRows}
          balances={balanceRows}
          initialGoalId={initialGoal}
          initialAccountId={initialAccount}
          onSave={movementEditor.mutation.mutate}
          onCancel={movementEditor.cancel}
          pending={movementEditor.mutation.isPending}
          error={movementEditor.mutation.error?.message}
        />
      )}
      {movementEditor.deleting && (
        <DeleteConfirmation
          onCancel={movementEditor.cancel}
          onConfirm={movementEditor.confirmDelete}
          pending={movementEditor.removal.isPending}
          error={movementEditor.removal.error?.message}
        />
      )}
      {expenseEditing && (
        <TransactionForm
          key={expenseEditing === 'new' ? 'new-expense' : expenseEditing.id}
          owner={owner}
          accounts={accountRows}
          categories={categoryRows}
          transaction={expenseEditing === 'new' ? undefined : expenseEditing}
          initialAccount={accountRows.find(
            (account) => account.id === initialAccount,
          )}
          savingsMode={{ goals: goalRows, allocations: allocationRows }}
          onClose={() => setExpenseEditing(null)}
          onSaved={() => {
            setExpenseEditing(null)
            setExpenseFeedback('Changes saved.')
          }}
        />
      )}
      {expenseDeleting && (
        <DeleteConfirmation
          onCancel={() => setExpenseDeleting(null)}
          onConfirm={() => {
            const scheduled = scheduleDelete(
              'transactions',
              expenseDeleting,
              () =>
                deleteTransaction(owner, expenseDeleting.id, expenseDeleting),
            )
            if (scheduled === undefined)
              removeExpense.mutate(expenseDeleting.id)
            else if (scheduled) setExpenseDeleting(null)
          }}
          pending={removeExpense.isPending}
          error={removeExpense.error?.message}
        />
      )}

      <section className="space-y-4">
        <SectionHeading
          title="Savings goals"
          description="Goal progress updates automatically as money is saved, withdrawn or spent."
          action="New savings goal"
          disabled={busy}
          onAdd={() => {
            clearFeedback()
            goalEditor.add()
          }}
        />
        {goalEditor.editing && (
          <GoalForm
            key={
              goalEditor.editing === 'new' ? 'new-goal' : goalEditor.editing.id
            }
            record={
              goalEditor.editing === 'new' ? undefined : goalEditor.editing
            }
            onSave={goalEditor.mutation.mutate}
            onCancel={goalEditor.cancel}
            pending={goalEditor.mutation.isPending}
            error={goalEditor.mutation.error?.message}
          />
        )}
        {goalEditor.deleting && (
          <DeleteConfirmation
            onCancel={goalEditor.cancel}
            onConfirm={goalEditor.confirmDelete}
            pending={goalEditor.removal.isPending}
            error={goalEditor.removal.error?.message}
          />
        )}
        <SavingsGoals
          goals={goalRows}
          allocations={allocationRows}
          disabled={busy}
          onEdit={(goal) => {
            clearFeedback()
            goalEditor.edit(goal)
          }}
          onDelete={(goal) => {
            clearFeedback()
            goalEditor.requestDelete(goal)
          }}
          onContribute={startGoalContribution}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t('Savings history')}</h2>
        {!history.length ? (
          <EmptyRecords
            message="No savings activity yet."
            description="Save money from an account to start tracking it."
          />
        ) : (
          <Card>
            <ul className="divide-y divide-border">
              {history
                .slice(
                  currentPage * historyPageSize,
                  (currentPage + 1) * historyPageSize,
                )
                .map((row) => {
                  const record = row.record
                  const label =
                    row.type === 'expense'
                      ? t('Paid from savings')
                      : row.record.kind === 'contribution'
                        ? t('Savings contribution')
                        : t('Savings withdrawal')
                  const name = record.description || label
                  return (
                    <li
                      key={`${row.type}-${record.id}`}
                      className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto]"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="font-medium break-words">{name}</p>
                        <p className="text-xs text-muted-foreground break-words">
                          {label} · {date(row.date)} ·{' '}
                          {goalName(
                            row.type === 'movement'
                              ? row.record.goal_id
                              : row.record.savings_goal_id,
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground break-words">
                          {row.type === 'movement'
                            ? t('From {source} to {destination}', {
                                source: accountName(row.record.from_account_id),
                                destination: accountName(
                                  row.record.to_account_id,
                                ),
                              })
                            : `${accountName(row.record.account_id)} · ${categoryRows.find((category) => category.id === row.record.category_id)?.name ?? t('Category')}`}
                        </p>
                        <p className="font-semibold break-all tabular-nums">
                          {money(record.amount_minor, record.currency)}
                        </p>
                      </div>
                      <RecordActions
                        name={name}
                        disabled={busy}
                        onEdit={() => {
                          clearFeedback()
                          if (row.type === 'movement') {
                            setMovementKind(row.record.kind)
                            setInitialGoal(undefined)
                            setInitialAccount(undefined)
                            movementEditor.edit(row.record)
                          } else setExpenseEditing(row.record)
                        }}
                        onDelete={() => {
                          clearFeedback()
                          if (row.type === 'movement')
                            movementEditor.requestDelete(row.record)
                          else {
                            removeExpense.reset()
                            setExpenseDeleting(row.record)
                          }
                        }}
                      />
                    </li>
                  )
                })}
            </ul>
            {lastPage > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <Button
                  disabled={busy || currentPage === 0}
                  onClick={() => setPage(currentPage - 1)}
                >
                  {t('Previous')}
                </Button>
                <span className="text-sm text-muted-foreground">
                  {t('Page {page} of {total}', {
                    page: number(currentPage + 1),
                    total: number(lastPage + 1),
                  })}
                </span>
                <Button
                  disabled={busy || currentPage === lastPage}
                  onClick={() => setPage(currentPage + 1)}
                >
                  {t('Next')}
                </Button>
              </div>
            )}
          </Card>
        )}
      </section>
    </div>
  )
}
