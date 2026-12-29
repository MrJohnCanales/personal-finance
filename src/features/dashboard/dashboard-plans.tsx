import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useLocale } from '@/app/locale-context'
import { Card } from '@/components/ui/card'
import { LoadingSkeleton } from '@/components/ui/loading-skeleton'
import { ErrorNotice } from '@/components/ui/form-controls'
import { localToday } from '@/lib/financial-period'
import {
  financeKey,
  listFinance,
  loadSavingsSnapshot,
  loadSpending,
  savingsSnapshotKey,
  spendingKey,
} from '@/features/finances/finance-data'
import {
  compareBudgetUsage,
  progressWidth,
  reservedAmount,
} from '@/features/finances/finance-domain'
import { formatPercent } from '@/features/reports/report-domain'
import {
  categoryKey,
  listCategories,
} from '@/features/transactions/transaction-data'

export function BudgetOverview({ owner }: { owner: string }) {
  const month = localToday().slice(0, 7)
  const { t, money, language, conceal, privateAmounts } = useLocale()
  const categories = useQuery({
    queryKey: categoryKey(owner),
    queryFn: ({ signal }) => listCategories(owner, signal),
  })
  const budgets = useQuery({
    queryKey: financeKey(owner, 'budgets'),
    queryFn: ({ signal }) => listFinance(owner, 'budgets', signal),
  })
  const spending = useQuery({
    queryKey: spendingKey(owner, month),
    queryFn: ({ signal }) => loadSpending(owner, month, signal),
  })
  const queries = [categories, budgets, spending]
  const failed = queries.find((query) => query.isError)
  const rows = (budgets.data ?? [])
    .filter((row) => row.month === `${month}-01`)
    .map((row) => ({
      id: row.id,
      name:
        categories.data?.find((category) => category.id === row.category_id)
          ?.name ?? t('Category'),
      currency: row.currency,
      limit: BigInt(row.limit_minor),
      spent: spending.data?.find((item) => item.id === row.id)?.spent,
    }))
    .sort(compareBudgetUsage)
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{t('Monthly budgets')}</h2>
        <Link
          to="/finances/budgets"
          className="text-sm font-semibold text-primary hover:underline"
        >
          {t('View all')}
        </Link>
      </div>
      <p className="text-xs text-muted-foreground">{t('This month')}</p>
      {failed?.error ? (
        <ErrorNotice
          message={failed.error.message}
          retry={() => void failed.refetch()}
        />
      ) : queries.some((query) => query.isPending) ? (
        <LoadingSkeleton
          label={t('Loading financial records...')}
          kind="list"
        />
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t('No budgets for this month.')}
        </p>
      ) : (
        <ul className="space-y-4">
          {rows.slice(0, 3).map((row) => {
            const spent = row.spent === undefined ? null : BigInt(row.spent)
            return (
              <li key={row.id} className="min-w-0 space-y-2">
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <span className="break-words font-medium">{row.name}</span>
                  {spent !== null && (
                    <span
                      className={
                        spent > row.limit
                          ? 'font-semibold text-destructive'
                          : 'text-muted-foreground'
                      }
                    >
                      {conceal(
                        formatPercent(spent, row.limit, language) ?? '0.00%',
                      )}
                    </span>
                  )}
                </div>
                {spent !== null && !privateAmounts && (
                  <div
                    aria-hidden="true"
                    className="h-2 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className={`h-full rounded-full ${spent > row.limit ? 'bg-destructive' : 'bg-primary'}`}
                      style={{ width: progressWidth(spent, row.limit) }}
                    />
                  </div>
                )}
                <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {t('Spent')}{' '}
                    {spent === null ? '—' : money(spent, row.currency)}
                  </span>
                  <span>
                    {t('Budget limit')} {money(row.limit, row.currency)}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

export function GoalOverview({ owner }: { owner: string }) {
  const today = localToday()
  const { t, date, money, language, conceal, privateAmounts } = useLocale()
  const goals = useQuery({
    queryKey: financeKey(owner, 'savings_goals'),
    queryFn: ({ signal }) => listFinance(owner, 'savings_goals', signal),
  })
  const allocations = useQuery({
    queryKey: savingsSnapshotKey(owner, today),
    queryFn: ({ signal }) => loadSavingsSnapshot(owner, today, signal),
  })
  const failed = [goals, allocations].find((query) => query.isError)
  const allocationRows = allocations.data ?? []
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{t('Savings goals')}</h2>
        <Link
          to="/finances/savings"
          className="text-sm font-semibold text-primary hover:underline"
        >
          {t('View all')}
        </Link>
      </div>
      <p className="text-xs text-muted-foreground">
        {t('As of {date}', { date: date(today) })}
      </p>
      {failed?.error ? (
        <ErrorNotice
          message={failed.error.message}
          retry={() => void failed.refetch()}
        />
      ) : goals.isPending || allocations.isPending ? (
        <LoadingSkeleton
          label={t('Loading financial records...')}
          kind="list"
        />
      ) : goals.data?.length && allocations.data ? (
        <ul className="space-y-4">
          {goals.data.slice(0, 3).map((goal) => {
            const saved = reservedAmount(allocationRows, goal.id)
            const target = BigInt(goal.target_minor)
            return (
              <li key={goal.id} className="min-w-0 space-y-2">
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <span className="break-words font-medium">{goal.name}</span>
                  <span className="font-semibold text-primary">
                    {conceal(formatPercent(saved, target, language) ?? '0.00%')}
                  </span>
                </div>
                {!privateAmounts && (
                  <div
                    aria-hidden="true"
                    className="h-2 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: progressWidth(saved, target) }}
                    />
                  </div>
                )}
                <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {t('Saved')} {money(saved, goal.currency)}
                  </span>
                  <span>
                    {saved >= target
                      ? t('Goal reached')
                      : `${t('Remaining')} ${money(target - saved, goal.currency)}`}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t('No savings goals yet.')}
        </p>
      )}
    </Card>
  )
}
