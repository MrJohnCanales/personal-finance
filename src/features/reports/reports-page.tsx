import { useLocale } from '@/app/locale-context'
import { lazy, Suspense, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight, Wallet, Percent } from 'lucide-react'
import { Link } from 'react-router'
import { Card } from '@/components/ui/card'
import { Button, ErrorNotice, inputClass } from '@/components/ui/form-controls'
import { PageHeading } from '@/components/layout/page-heading'
import { FinancialPeriod } from '@/components/layout/financial-period'
import { useAuth } from '@/features/auth/auth-context'
import { currencies } from '@/features/transactions/transaction-domain'
import { presetRange } from '@/lib/financial-period'
import {
  previousRange,
  savingsRate,
  granularities,
  type ReportSelection,
  type ReportSnapshot,
} from './report-domain'
import { loadReport, reportKey } from './report-data'
import { SavingsPeriodPanel } from '@/features/finances/savings-period-panel'
import {
  CategoryBreakdown,
  ComparisonTable,
  TrendTable,
} from './report-details'

const ReportTrendChart = lazy(() =>
  import('./report-chart').then((module) => ({
    default: module.ReportTrendChart,
  })),
)

function ReportSummary({ report }: { report: ReportSnapshot }) {
  const { t, money, language, count } = useLocale()
  const { current, currency } = report
  const metrics = [
    {
      label: t('Total income'),
      value: money(current.income, currency),
      icon: ArrowDownLeft,
      color: 'text-primary',
    },
    {
      label: t('Total expenses'),
      value: money(current.expenses, currency),
      icon: ArrowUpRight,
      color: 'text-destructive',
    },
    {
      label: t('Period net balance'),
      value: money(current.net, currency),
      icon: Wallet,
      color: BigInt(current.net) < 0n ? 'text-destructive' : 'text-primary',
    },
    {
      label: t('Cash flow savings rate'),
      value: savingsRate(current, language) ?? 'N/A',
      icon: Percent,
      color: 'text-primary',
    },
  ]
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <Card key={metric.label} className="min-w-0 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">{metric.label}</p>
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-lg bg-muted ${metric.color}`}
              >
                <metric.icon size={18} aria-hidden="true" />
              </span>
            </div>
            <p className="break-all text-xl font-semibold tracking-tight tabular-nums">
              {metric.value}
            </p>
          </Card>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {count(current.count, true)}.{' '}
        {t(
          'Cash flow savings rate is period net balance divided by income. It is unavailable when income is zero.',
        )}
      </p>
    </div>
  )
}

function Reports({ owner }: { owner: string }) {
  const { t } = useLocale()
  const [selection, setSelection] = useState<ReportSelection>(() => ({
    range: presetRange('this-month'),
    period: 'this-month',
    currency: null,
    granularity: 'month',
  }))
  const query = useQuery({
    queryKey: reportKey(owner, selection),
    queryFn: ({ signal }) => loadReport(owner, selection, signal),
  })
  const comparison = previousRange(selection.range, selection.period)
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeading
          title={t('Reports')}
          description={t('Review financial activity and spending trends.')}
        />
        <Link
          to="/transactions"
          className="inline-flex min-h-11 items-center rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold hover:bg-muted"
        >
          {t('View transactions')}
        </Link>
      </div>
      <FinancialPeriod
        range={selection.range}
        label="Report period"
        ariaLabel={t('Report period')}
        onChange={(range, period) =>
          setSelection((current) => ({ ...current, range, period }))
        }
      />
      <Card className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-sm font-medium">{t('Reporting currency')}</p>
          <div
            role="group"
            aria-label={t('Report currency')}
            className="flex gap-1 rounded-lg border border-border p-1"
          >
            {currencies.map((code) => (
              <Button
                key={code}
                className="min-h-10 px-4"
                variant={
                  (selection.currency ?? query.data?.currency) === code
                    ? 'primary'
                    : 'secondary'
                }
                aria-pressed={
                  (selection.currency ?? query.data?.currency) === code
                }
                onClick={() =>
                  setSelection((current) => ({ ...current, currency: code }))
                }
              >
                {code}
              </Button>
            ))}
          </div>
        </div>
        <label className="block min-w-0 space-y-1.5 text-sm font-medium">
          <span>{t('Trend grouping')}</span>
          <select
            className={inputClass}
            value={selection.granularity}
            onChange={(event) => {
              const value = granularities.find(
                (item) => item === event.target.value,
              )
              if (value)
                setSelection((current) => ({ ...current, granularity: value }))
            }}
          >
            <option value="month">{t('Monthly')}</option>
            <option value="year">{t('Yearly')}</option>
          </select>
        </label>
      </Card>
      {query.isPending ? (
        <Card
          role="status"
          className="py-10 text-center text-sm text-muted-foreground"
        >
          {t('Loading your financial report...')}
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
          <p className="text-sm text-muted-foreground">
            {t('Combined USD and NIO activity using recorded exchange rates.')}
          </p>
          <ReportSummary report={query.data} />
          <ComparisonTable report={query.data} previousRange={comparison} />
        </>
      )}
      <SavingsPeriodPanel
        owner={owner}
        range={selection.range}
        previous={comparison}
        granularity={selection.granularity}
      />
      {query.isSuccess && (
        <>
          <Suspense
            fallback={<Card role="status">{t('Loading report chart...')}</Card>}
          >
            <ReportTrendChart report={query.data} />
          </Suspense>
          <TrendTable report={query.data} />
          <div className="grid gap-5 xl:grid-cols-2">
            <CategoryBreakdown report={query.data} kind="expense" />
            <CategoryBreakdown report={query.data} kind="income" />
          </div>
        </>
      )}
    </div>
  )
}

export function ReportsPage() {
  const { session } = useAuth()
  return session ? (
    <Reports key={session.user.id} owner={session.user.id} />
  ) : null
}
