import { useLocale } from '@/app/locale-context'
import { lazy, Suspense, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  ReceiptText,
  Plus,
  ArrowLeftRight,
  ArrowRight,
  PiggyBank,
} from 'lucide-react'
import { Link } from 'react-router'
import { Card } from '@/components/ui/card'
import { PageHeading } from '@/components/layout/page-heading'
import { ErrorNotice } from '@/components/ui/form-controls'
import { useAuth } from '@/features/auth/auth-context'
import { dashboardKey, loadDashboard } from './dashboard-data'
import {
  presetRange,
  type DashboardSummary,
  type DashboardSnapshot,
  type DateRange,
} from './dashboard-domain'
import { FinancialPeriod } from '@/components/layout/financial-period'
import { SavingsPeriodPanel } from '@/features/finances/savings-period-panel'
const DashboardCharts = lazy(() =>
  import('./dashboard-charts').then((module) => ({
    default: module.DashboardCharts,
  })),
)

function CurrencySummary({
  summary,
  to,
}: {
  summary: DashboardSummary
  to: string
}) {
  const { t, money, date, count } = useLocale()
  return (
    <Card className="space-y-3 border-border/80">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
            <Wallet size={19} aria-hidden="true" />
          </span>
          <h2 className="font-bold">
            {t('Combined balance')} ? {summary.currency}
          </h2>
        </div>
      </div>
      <div className="rounded-xl bg-primary/5 p-3 sm:p-4">
        <p className="text-sm text-muted-foreground">{t('Recorded balance')}</p>
        <p
          className={`mt-1 break-all text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${BigInt(summary.balance) < 0n ? 'text-destructive' : 'text-foreground'}`}
        >
          {money(summary.balance, summary.currency)}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t('As of {date}', { date: date(to) })}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 divide-x divide-border">
        <div className="min-w-0 pr-3">
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <ArrowDownLeft
              size={17}
              aria-hidden="true"
              className="text-primary"
            />{' '}
            {t('Total income')}
          </p>
          <p className="mt-1 break-all font-semibold tabular-nums">
            {money(summary.income, summary.currency)}
          </p>
        </div>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <ArrowUpRight
              size={17}
              aria-hidden="true"
              className="text-destructive"
            />{' '}
            {t('Total expenses')}
          </p>
          <p className="mt-1 break-all font-semibold tabular-nums">
            {money(summary.expenses, summary.currency)}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <span className="text-sm text-muted-foreground">
          {t('Period net balance')}
        </span>
        <span className="break-all font-semibold tabular-nums">
          {money(
            (BigInt(summary.income) - BigInt(summary.expenses)).toString(),
            summary.currency,
          )}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        {count(summary.count, true)}
      </p>
    </Card>
  )
}

function QuickActions() {
  const { t } = useLocale()
  const actions = [
    {
      to: '/transactions?new=1&kind=expense',
      label: 'Record expense',
      icon: ArrowUpRight,
      color: 'bg-destructive/10 text-destructive',
    },
    {
      to: '/transactions?new=1&kind=income',
      label: 'Record income',
      icon: ArrowDownLeft,
      color: 'bg-primary/10 text-primary',
    },
    {
      to: '/finances/accounts#transfers',
      label: 'Transfer money',
      icon: ArrowLeftRight,
      color: 'bg-muted text-foreground',
    },
    {
      to: '/finances/savings?operation=contribution',
      label: 'Save money',
      icon: PiggyBank,
      color: 'bg-primary/10 text-primary',
    },
  ] as const
  return (
    <div
      role="group"
      aria-label={t('Quick actions')}
      className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4"
    >
      {actions.map(({ to, label, icon: Icon, color }) => (
        <Link
          key={to}
          to={to}
          className="flex min-w-0 flex-col items-center gap-2 rounded-2xl border border-border bg-card px-2 py-3 text-center text-xs font-semibold shadow-sm transition-colors hover:border-primary/50 hover:bg-muted/60 sm:flex-row sm:gap-3 sm:px-4 sm:py-4 sm:text-left sm:text-sm"
        >
          <span
            className={`grid size-10 shrink-0 place-items-center rounded-xl ${color}`}
          >
            <Icon size={21} aria-hidden="true" />
          </span>
          <span className="min-w-0 break-words">{t(label)}</span>
          <ArrowRight
            size={17}
            className="ml-auto hidden shrink-0 text-muted-foreground lg:block"
            aria-hidden="true"
          />
        </Link>
      ))}
    </div>
  )
}

function RecentTransactions({ rows }: { rows: DashboardSnapshot['recent'] }) {
  const { t, money, date } = useLocale()
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">{t('Recent transactions')}</h2>
          <p className="text-xs text-muted-foreground">
            {t('Latest five in the selected period')}
          </p>
        </div>
        <Link
          to="/transactions"
          className="text-sm font-semibold text-primary hover:underline"
        >
          {t('View all')}
        </Link>
      </div>
      {rows.length ? (
        <ul className="divide-y divide-border">
          {rows.map((row) => {
            const income = row.kind === 'income'
            const Icon = income ? ArrowDownLeft : ArrowUpRight
            return (
              <li
                key={row.id}
                className="flex flex-wrap items-center gap-3 py-3"
              >
                <span
                  className={`grid size-10 shrink-0 place-items-center rounded-xl ${income ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive'}`}
                >
                  <Icon size={19} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium">
                    {row.description || row.category}
                  </p>
                  <p className="break-words text-xs text-muted-foreground">
                    {row.category} · {date(row.date)}
                  </p>
                </div>
                <p
                  className={`ml-auto break-all text-right text-sm font-semibold tabular-nums ${income ? 'text-primary' : 'text-foreground'}`}
                >
                  {income ? '+' : '−'}
                  {money(row.amount, row.currency)}
                </p>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <ReceiptText
            size={28}
            className="text-muted-foreground"
            aria-hidden="true"
          />
          <p className="font-medium">{t('No transactions in this period')}</p>
          <Link
            to="/transactions?new=1"
            className="text-sm text-primary hover:underline"
          >
            {t('Record a transaction')}
          </Link>
        </div>
      )}
    </Card>
  )
}

function Dashboard({ owner }: { owner: string }) {
  const { t } = useLocale()
  const [range, setRange] = useState<DateRange>(() => presetRange('this-month'))
  const query = useQuery({
    queryKey: dashboardKey(owner, range),
    queryFn: ({ signal }) => loadDashboard(owner, range, signal),
  })
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeading
          title={t('Dashboard')}
          description={t('An overview of your personal finances.')}
        />
        <Link
          to="/transactions?new=1"
          className="hidden min-h-11 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground sm:inline-flex"
        >
          <Plus size={18} aria-hidden="true" /> {t('New transaction')}
        </Link>
      </div>
      <QuickActions />
      <FinancialPeriod
        range={range}
        onChange={setRange}
        ariaLabel={t('Dashboard period')}
      />
      {query.isPending ? (
        <Card
          role="status"
          className="py-10 text-center text-sm text-muted-foreground"
        >
          {t('Loading your financial overview...')}
        </Card>
      ) : query.isError ? (
        <div className="space-y-2">
          <ErrorNotice
            message={query.error.message}
            retry={() => void query.refetch()}
          />
          {query.error.message === 'Set an exchange rate in Settings.' && (
            <Link
              to="/settings"
              className="text-sm font-medium text-primary underline"
            >
              {t('Currency preferences')}
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-4">
            {query.data.summaries.map((summary) => (
              <CurrencySummary
                key={summary.currency}
                summary={summary}
                to={range.to}
              />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {t('Combined USD and NIO activity using recorded exchange rates.')}{' '}
            <Link to="/settings" className="font-medium text-primary underline">
              {t('Currency preferences')}
            </Link>
          </p>
        </>
      )}
      <SavingsPeriodPanel owner={owner} range={range} />
      <Link
        to="/finances/accounts"
        className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/50 hover:bg-muted/40 sm:p-4"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Wallet size={21} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-semibold">{t('Account balances')}</p>
          <p className="text-xs text-muted-foreground">
            {t('Total balances include available funds and reserved savings.')}
          </p>
        </div>
        <ArrowRight
          size={19}
          className="shrink-0 text-primary"
          aria-hidden="true"
        />
      </Link>
      {query.isSuccess && (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="min-w-0 xl:order-2">
            <RecentTransactions rows={query.data.recent} />
          </div>
          <div className="min-w-0 space-y-4 xl:order-1">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">
                {t('Financial activity')}
              </h2>
            </div>
            <Suspense
              fallback={
                <Card role="status" className="text-sm text-muted-foreground">
                  {t('Loading charts...')}
                </Card>
              }
            >
              <DashboardCharts
                snapshot={query.data}
                currency={query.data.summaries[0].currency}
                range={range}
              />
            </Suspense>
          </div>
        </div>
      )}
    </div>
  )
}

export function DashboardPage() {
  const { session } = useAuth()
  return session ? (
    <Dashboard key={session.user.id} owner={session.user.id} />
  ) : null
}
