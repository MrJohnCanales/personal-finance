import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ChevronDown, PiggyBank } from 'lucide-react'
import { useLocale } from '@/app/locale-context'
import { Card } from '@/components/ui/card'
import { LoadingSkeleton } from '@/components/ui/loading-skeleton'
import { ErrorNotice } from '@/components/ui/form-controls'
import { chartDate, type DateRange } from '@/lib/financial-period'
import type { Message } from '@/lib/i18n'
import { loadSavingsPeriod, savingsPeriodKey } from './savings-period-data'
import type {
  SavingsPeriodMetrics,
  SavingsPeriodSnapshot,
} from './savings-period-domain'

const flows = [
  { key: 'saved', label: 'Money saved' },
  { key: 'withdrawn', label: 'Savings withdrawn' },
  { key: 'spent', label: 'Paid from savings' },
] as const satisfies { key: keyof SavingsPeriodMetrics; label: Message }[]

const balanceMetrics = [
  { key: 'total', label: 'Total balance' },
  { key: 'available', label: 'Available balance' },
  { key: 'reserved', label: 'Reserved savings' },
] as const satisfies { key: keyof SavingsPeriodMetrics; label: Message }[]

function SavingsPeriodCard({
  row,
  to,
  compact,
}: {
  row: SavingsPeriodMetrics
  to: string
  compact: boolean
}) {
  const { t, money, date } = useLocale()
  return (
    <Card
      className={compact ? 'min-w-0 space-y-2 p-3 sm:p-4' : 'min-w-0 space-y-4'}
    >
      <div className="flex items-center justify-between gap-2">
        <h3
          className={
            compact
              ? 'text-sm font-semibold text-muted-foreground'
              : 'font-semibold'
          }
        >
          {row.currency}
        </h3>
        {!compact && (
          <PiggyBank
            size={22}
            className="shrink-0 text-primary"
            aria-hidden="true"
          />
        )}
      </div>
      <div
        className={
          compact ? 'space-y-2' : 'space-y-3 rounded-xl bg-muted/55 p-3 sm:p-4'
        }
      >
        {!compact && (
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-sm font-semibold">{t('Account balances')}</h4>
            <p className="text-xs text-muted-foreground">
              {t('As of {date}', { date: date(to) })}
            </p>
          </div>
        )}
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
          {(compact
            ? [balanceMetrics[1], balanceMetrics[2]]
            : balanceMetrics
          ).map(({ key, label }) => (
            <div
              key={key}
              className={
                compact && key === 'reserved'
                  ? 'col-span-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1'
                  : key === (compact ? 'available' : 'total')
                    ? 'col-span-2 min-w-0'
                    : 'min-w-0'
              }
            >
              <dt className="text-muted-foreground">{t(label)}</dt>
              <dd
                className={`break-words font-semibold tabular-nums ${key === (compact ? 'available' : 'total') ? 'text-2xl tracking-tight sm:text-3xl' : ''} ${key === 'reserved' ? 'text-primary' : ''}`}
              >
                {money(row[key], row.currency)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <details
        className={
          compact
            ? 'group border-t border-border'
            : 'group rounded-xl border border-border'
        }
        open={!compact}
      >
        <summary
          aria-label={`${t(compact ? 'Balance and savings details' : 'Net savings contribution')} (${row.currency})`}
          className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden ${compact ? 'py-1' : 'rounded-xl bg-primary/5 p-3'}`}
        >
          <div
            className={
              compact
                ? 'flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-2 gap-y-0'
                : 'min-w-0'
            }
          >
            <p className="text-sm text-muted-foreground">
              {t(
                compact
                  ? 'Balance and savings details'
                  : 'Net savings contribution',
              )}
            </p>
            {!compact && (
              <p
                className={`mt-1 break-words text-lg font-bold tabular-nums ${BigInt(row.net) < 0n ? 'text-destructive' : 'text-primary'}`}
              >
                {money(row.net, row.currency)}
              </p>
            )}
          </div>
          <ChevronDown
            size={18}
            className="shrink-0 text-muted-foreground group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <dl className="grid grid-cols-2 gap-3 p-3 text-sm">
          {compact && (
            <>
              <div className="min-w-0">
                <dt className="text-muted-foreground">{t('Total balance')}</dt>
                <dd className="break-words font-semibold tabular-nums">
                  {money(row.total, row.currency)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">
                  {t('Net savings contribution')}
                </dt>
                <dd
                  className={`break-words font-semibold tabular-nums ${BigInt(row.net) < 0n ? 'text-destructive' : 'text-primary'}`}
                >
                  {money(row.net, row.currency)}
                </dd>
              </div>
            </>
          )}
          {flows.map(({ key, label }) => (
            <div key={key} className="min-w-0">
              <dt className="text-muted-foreground">{t(label)}</dt>
              <dd className="break-all font-semibold tabular-nums">
                {money(row[key], row.currency)}
              </dd>
            </div>
          ))}
          <div className="min-w-0">
            <dt className="text-muted-foreground">
              {t('Opening reserved savings')}
            </dt>
            <dd className="break-all font-semibold tabular-nums">
              {money(row.opening_reserved, row.currency)}
            </dd>
          </div>
        </dl>
      </details>
    </Card>
  )
}

const compareMetrics = [
  ...flows,
  { key: 'net', label: 'Net savings contribution' },
  { key: 'reserved', label: 'Reserved savings' },
  { key: 'available', label: 'Available balance' },
] as const satisfies { key: keyof SavingsPeriodMetrics; label: Message }[]

function SavingsComparison({
  snapshot,
  previous,
}: {
  snapshot: SavingsPeriodSnapshot
  previous: DateRange | null
}) {
  const { t, date, money } = useLocale()
  if (!snapshot.previous || !previous) return null
  return (
    <Card className="min-w-0 space-y-3">
      <h3 className="font-semibold">{t('Savings period comparison')}</h3>
      <p className="text-xs text-muted-foreground">
        {t('Previous period {from} to {to}', {
          from: date(previous.from ?? previous.to),
          to: date(previous.to),
        })}
      </p>
      {snapshot.current.map((current) => {
        const prior = snapshot.previous?.find(
          (row) => row.currency === current.currency,
        )
        if (!prior) return null
        return (
          <div key={current.currency} className="space-y-1.5">
            <h4 className="text-sm font-semibold">{current.currency}</h4>
            <div
              className="overflow-x-auto"
              role="region"
              aria-label={`${t('Savings period comparison')} (${current.currency})`}
              tabIndex={0}
            >
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-2 py-2 text-left">
                      {t('Metric')}
                    </th>
                    <th
                      scope="col"
                      className="whitespace-nowrap px-2 py-2 text-right"
                    >
                      {t('Current period')}
                    </th>
                    <th
                      scope="col"
                      className="whitespace-nowrap px-2 py-2 text-right"
                    >
                      {t('Previous period')}
                    </th>
                    <th
                      scope="col"
                      className="whitespace-nowrap px-2 py-2 text-right"
                    >
                      {t('Change')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {compareMetrics.map(({ key, label }) => {
                    const change = BigInt(current[key]) - BigInt(prior[key])
                    return (
                      <tr key={key}>
                        <th
                          scope="row"
                          className="whitespace-nowrap px-2 py-2 text-left font-medium"
                        >
                          {t(label)}
                        </th>
                        <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                          {money(current[key], current.currency)}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                          {money(prior[key], current.currency)}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                          {change > 0n ? '+' : ''}
                          {money(change, current.currency)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}
    </Card>
  )
}

function SavingsTrend({
  snapshot,
  granularity,
}: {
  snapshot: SavingsPeriodSnapshot
  granularity: 'month' | 'year'
}) {
  const { t, money, chartLabel } = useLocale()
  return (
    <Card className="min-w-0 space-y-3">
      <h3 className="font-semibold">
        {t(
          granularity === 'month'
            ? 'Monthly savings details'
            : 'Yearly savings details',
        )}
      </h3>
      {snapshot.trend.length ? (
        <div
          className="overflow-x-auto"
          role="region"
          aria-label={t('Savings trend')}
          tabIndex={0}
        >
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th
                  scope="col"
                  className="whitespace-nowrap px-2 py-3 text-left"
                >
                  {t('Date')}
                </th>
                <th scope="col" className="px-2 py-3 text-left">
                  {t('Currency')}
                </th>
                {flows.map(({ key, label }) => (
                  <th
                    key={key}
                    scope="col"
                    className="whitespace-nowrap px-2 py-3 text-right"
                  >
                    {t(label)}
                  </th>
                ))}
                <th
                  scope="col"
                  className="whitespace-nowrap px-2 py-3 text-right"
                >
                  {t('Net savings contribution')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {snapshot.trend.map((row) => (
                <tr key={`${row.date}-${row.currency}`}>
                  <th
                    scope="row"
                    className="whitespace-nowrap px-2 py-3 text-left font-medium"
                  >
                    {chartLabel(chartDate(row.date), granularity)}
                  </th>
                  <td className="px-2 py-3">{row.currency}</td>
                  {flows.map(({ key }) => (
                    <td
                      key={key}
                      className="whitespace-nowrap px-2 py-3 text-right tabular-nums"
                    >
                      {money(row[key], row.currency)}
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-2 py-3 text-right font-medium tabular-nums">
                    {money(row.net, row.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t('No savings activity in the selected period.')}
        </p>
      )}
    </Card>
  )
}

export function SavingsPeriodPanel({
  owner,
  range,
  previous = null,
  granularity = null,
  compact = false,
}: {
  owner: string
  range: DateRange
  previous?: DateRange | null
  granularity?: 'month' | 'year' | null
  compact?: boolean
}) {
  const { t, date } = useLocale()
  const selection = { range, previous, granularity }
  const query = useQuery({
    queryKey: savingsPeriodKey(owner, selection),
    queryFn: ({ signal }) => loadSavingsPeriod(owner, selection, signal),
  })

  return (
    <section className="space-y-3" aria-labelledby="savings-period-heading">
      <div
        className={
          compact
            ? 'grid gap-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center'
            : 'flex flex-wrap items-center justify-between gap-2'
        }
      >
        <h2 id="savings-period-heading" className="text-xl font-semibold">
          {t(compact ? 'Account balances and savings' : 'Savings activity')}
        </h2>
        <div className="flex flex-wrap items-center gap-x-4">
          {compact && (
            <p className="mr-auto text-xs text-muted-foreground">
              {t('As of {date}', { date: date(range.to) })}
            </p>
          )}
          {compact && (
            <Link
              to="/finances/accounts"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline"
            >
              {t('Accounts')}
            </Link>
          )}
          <Link
            to="/finances/savings"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline"
          >
            {t(compact ? 'Savings' : 'Manage savings')}
          </Link>
        </div>
      </div>
      {!compact && (
        <p className="text-sm text-muted-foreground">
          {t(
            'Savings activity is shown in the original account currency. Net savings contribution subtracts withdrawals and savings-funded expenses from money saved.',
          )}
        </p>
      )}
      {query.isPending ? (
        <LoadingSkeleton label={t('Loading savings activity...')} />
      ) : query.isError ? (
        <ErrorNotice
          message={query.error.message}
          retry={() => void query.refetch()}
        />
      ) : (
        <>
          <div className="grid gap-3 lg:grid-cols-2">
            {query.data.current.map((row) => (
              <SavingsPeriodCard
                key={row.currency}
                row={row}
                to={range.to}
                compact={compact}
              />
            ))}
          </div>
          {granularity && (
            <>
              <SavingsComparison snapshot={query.data} previous={previous} />
              <SavingsTrend snapshot={query.data} granularity={granularity} />
            </>
          )}
        </>
      )}
    </section>
  )
}
