import { useLocale } from '@/app/locale-context'
import { lazy, Suspense, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight, ReceiptText } from 'lucide-react'
import { Link } from 'react-router'
import { Card } from '@/components/ui/card'
import { DetailSection } from '@/components/ui/detail-section'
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
import type { Period } from '@/lib/financial-period'
import { SavingsPeriodPanel } from '@/features/finances/savings-period-panel'
import { BudgetOverview, GoalOverview } from './dashboard-plans'
import { DashboardCustomizer } from './dashboard-customizer'
import {
  useDashboardLayout,
  type DashboardSection,
} from './dashboard-preferences'
import { OnboardingGuide } from './onboarding-guide'
import { LoadingSkeleton } from '@/components/ui/loading-skeleton'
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
      <h2 className="font-semibold">
        {t('Income vs expenses')} ({summary.currency})
      </h2>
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
      <DetailSection title={t('Recorded transaction balance')}>
        <p
          className={`break-words text-lg font-semibold tabular-nums ${BigInt(summary.balance) < 0n ? 'text-destructive' : ''}`}
        >
          {money(summary.balance, summary.currency)}
        </p>
        <p className="text-xs text-muted-foreground">
          {t('As of {date}', { date: date(to) })} · {count(summary.count, true)}
        </p>
      </DetailSection>
    </Card>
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
                    {row.description && `${row.category} · `}
                    {date(row.date)}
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
        </div>
      )}
    </Card>
  )
}

function Dashboard({ owner }: { owner: string }) {
  const { t, privateAmounts } = useLocale()
  const { layout, update } = useDashboardLayout(owner)
  const [range, setRange] = useState<DateRange>(() => presetRange('this-month'))
  const [period, setPeriod] = useState<Period>('this-month')
  const visible = layout.filter((item) => item.visible)
  const needsDashboard = visible.some((item) =>
    ['cash-flow', 'recent', 'charts'].includes(item.id),
  )
  const query = useQuery({
    queryKey: dashboardKey(owner, range),
    queryFn: ({ signal }) => loadDashboard(owner, range, signal),
    enabled: needsDashboard,
  })
  const sections: Record<DashboardSection, React.ReactNode> = {
    balances: <SavingsPeriodPanel owner={owner} range={range} compact />,
    'cash-flow': query.isSuccess ? (
      <div className="space-y-2">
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
      </div>
    ) : query.isPending ? (
      <LoadingSkeleton label={t('Loading your financial overview...')} />
    ) : null,
    recent: query.isSuccess ? (
      <RecentTransactions rows={query.data.recent} />
    ) : query.isPending ? (
      <LoadingSkeleton label={t('Loading transactions...')} kind="list" />
    ) : null,
    budgets: <BudgetOverview owner={owner} />,
    goals: <GoalOverview owner={owner} />,
    charts: query.isSuccess && (
      <DetailSection title={t('Financial activity')}>
        {privateAmounts ? (
          <p className="p-3 text-sm text-muted-foreground">
            {t('Financial charts are hidden in privacy mode.')}
          </p>
        ) : (
          <Suspense
            fallback={
              <LoadingSkeleton label={t('Loading charts...')} kind="chart" />
            }
          >
            <DashboardCharts
              snapshot={query.data}
              currency={query.data.summaries[0].currency}
              range={range}
            />
          </Suspense>
        )}
      </DetailSection>
    ),
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeading title={t('Dashboard')} />
        <DashboardCustomizer layout={layout} onChange={update} />
      </div>
      <OnboardingGuide owner={owner} />
      {visible.some((item) =>
        ['balances', 'cash-flow', 'recent', 'charts'].includes(item.id),
      ) && (
        <FinancialPeriod
          range={range}
          initialPeriod={period}
          onChange={(nextRange, nextPeriod) => {
            setRange(nextRange)
            setPeriod(nextPeriod)
          }}
          ariaLabel={t('Dashboard period')}
        />
      )}
      {needsDashboard && query.isError && (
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
      )}
      {!visible.length && (
        <Card className="text-sm text-muted-foreground">
          {t(
            'Your dashboard is empty. Choose sections using Customize dashboard.',
          )}
        </Card>
      )}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        {visible.map((item, index) => {
          if (!sections[item.id]) return null
          const pairedSection =
            item.id === 'budgets'
              ? 'goals'
              : item.id === 'goals'
                ? 'budgets'
                : null
          const paired =
            pairedSection &&
            (visible[index - 1]?.id === pairedSection ||
              visible[index + 1]?.id === pairedSection)
          return (
            <div
              key={item.id}
              className={paired ? 'min-w-0' : 'min-w-0 lg:col-span-2'}
            >
              {sections[item.id]}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function DashboardPage() {
  const { session } = useAuth()
  return session ? (
    <Dashboard key={session.user.id} owner={session.user.id} />
  ) : null
}
