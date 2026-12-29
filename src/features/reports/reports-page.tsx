import { useLocale } from '@/app/locale-context'
import { lazy, Suspense } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight, Wallet, Percent } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { Card } from '@/components/ui/card'
import { DetailSection } from '@/components/ui/detail-section'
import { LoadingSkeleton } from '@/components/ui/loading-skeleton'
import {
  Button,
  ErrorNotice,
  Field,
  inputClass,
} from '@/components/ui/form-controls'
import { PageHeading } from '@/components/layout/page-heading'
import { FinancialPeriod } from '@/components/layout/financial-period'
import { useAuth } from '@/features/auth/auth-context'
import { currencies } from '@/features/transactions/transaction-domain'
import { presetRange, periods, customRangeSchema } from '@/lib/financial-period'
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
  const { t, money, language, count, conceal } = useLocale()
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
      value: conceal(savingsRate(current, language) ?? 'N/A'),
      icon: Percent,
      color: 'text-primary',
    },
  ]
  return (
    <div className="space-y-3">
      <Card className="grid grid-cols-2 gap-x-4 gap-y-5 xl:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">{metric.label}</p>
              <span
                className={`hidden size-8 shrink-0 place-items-center rounded-lg bg-muted sm:grid ${metric.color}`}
              >
                <metric.icon size={18} aria-hidden="true" />
              </span>
            </div>
            <p className="break-words text-lg font-semibold tracking-tight tabular-nums sm:text-xl">
              {metric.value}
            </p>
          </div>
        ))}
      </Card>
      <p className="text-xs text-muted-foreground">
        {count(current.count, true)}.
      </p>
    </div>
  )
}

function Reports({ owner }: { owner: string }) {
  const { t, privateAmounts } = useLocale()
  const [params, setParams] = useSearchParams()
  const requestedPeriod =
    periods.find((period) => period === params.get('period')) ?? 'this-month'
  const custom = customRangeSchema.safeParse({
    from: params.get('from'),
    to: params.get('to'),
  })
  const period =
    requestedPeriod === 'custom' && !custom.success
      ? 'this-month'
      : requestedPeriod
  const selection: ReportSelection = {
    period,
    range:
      period === 'custom' && custom.success
        ? custom.data
        : presetRange(period === 'custom' ? 'this-month' : period),
    currency:
      currencies.find((currency) => currency === params.get('currency')) ??
      null,
    granularity:
      granularities.find((value) => value === params.get('group')) ?? 'month',
  }
  const setSelection = (next: ReportSelection) => {
    const nextParams = new URLSearchParams({
      period: next.period,
      group: next.granularity,
    })
    if (next.currency) nextParams.set('currency', next.currency)
    if (next.period === 'custom' && next.range.from) {
      nextParams.set('from', next.range.from)
      nextParams.set('to', next.range.to)
    }
    setParams(nextParams, { replace: true })
  }
  const query = useQuery({
    queryKey: reportKey(owner, selection),
    queryFn: ({ signal }) => loadReport(owner, selection, signal),
  })
  const comparison = previousRange(selection.range, selection.period)
  return (
    <div className="space-y-5">
      <PageHeading title={t('Reports')} />
      <FinancialPeriod
        range={selection.range}
        initialPeriod={selection.period}
        label="Report period"
        ariaLabel={t('Report period')}
        onChange={(range, period) =>
          setSelection({ ...selection, range, period })
        }
      >
        <div className="grid min-w-0 grid-cols-2 items-end gap-3">
          <div className="min-w-0 space-y-1.5">
            <p className="text-sm font-medium">{t('Reporting currency')}</p>
            <div
              role="group"
              aria-label={t('Report currency')}
              className="grid h-12 min-w-0 grid-cols-2 gap-px rounded-xl border border-border bg-muted/50 p-px"
            >
              {currencies.map((code) => (
                <Button
                  key={code}
                  className="h-full min-h-0 min-w-0 rounded-lg border-0 px-1 py-0 shadow-none"
                  variant={
                    (selection.currency ?? query.data?.currency) === code
                      ? 'primary'
                      : 'secondary'
                  }
                  aria-pressed={
                    (selection.currency ?? query.data?.currency) === code
                  }
                  onClick={() => setSelection({ ...selection, currency: code })}
                >
                  {code}
                </Button>
              ))}
            </div>
          </div>
          <Field label={t('Trend grouping')}>
            <select
              className={`${inputClass} h-12`}
              value={selection.granularity}
              onChange={(event) => {
                const value = granularities.find(
                  (item) => item === event.target.value,
                )
                if (value)
                  setSelection({
                    ...selection,
                    granularity: value,
                  })
              }}
            >
              <option value="month">{t('Monthly')}</option>
              <option value="year">{t('Yearly')}</option>
            </select>
          </Field>
        </div>
      </FinancialPeriod>
      {query.isPending ? (
        <LoadingSkeleton label={t('Loading your financial report...')} />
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
          <ReportSummary report={query.data} />
        </>
      )}
      {query.isSuccess && (
        <>
          {privateAmounts ? (
            <Card className="text-sm text-muted-foreground">
              {t('Financial charts are hidden in privacy mode.')}
            </Card>
          ) : (
            <Suspense
              fallback={
                <LoadingSkeleton
                  label={t('Loading report chart...')}
                  kind="chart"
                />
              }
            >
              <ReportTrendChart report={query.data} range={selection.range} />
            </Suspense>
          )}
          <CategoryBreakdown
            report={query.data}
            kind="expense"
            range={selection.range}
          />
          <DetailSection title={t('Detailed report tables')}>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>
                {t(
                  'Combined USD and NIO activity using recorded exchange rates.',
                )}
              </p>
              <p>
                {t(
                  'Cash flow savings rate is period net balance divided by income. It is unavailable when income is zero.',
                )}
              </p>
            </div>
            <ComparisonTable report={query.data} previousRange={comparison} />
            <TrendTable report={query.data} range={selection.range} />
            <CategoryBreakdown
              report={query.data}
              kind="income"
              range={selection.range}
            />
          </DetailSection>
        </>
      )}
      <DetailSection title={t('Savings activity')}>
        <SavingsPeriodPanel
          owner={owner}
          range={selection.range}
          previous={comparison}
          granularity={selection.granularity}
        />
      </DetailSection>
    </div>
  )
}

export function ReportsPage() {
  const { session } = useAuth()
  return session ? (
    <Reports key={session.user.id} owner={session.user.id} />
  ) : null
}
