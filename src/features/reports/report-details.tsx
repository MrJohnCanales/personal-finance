import { useLocale } from '@/app/locale-context'
import { Card } from '@/components/ui/card'
import { Link } from 'react-router'
import { chartDate, type DateRange } from '@/lib/financial-period'
import type { Message } from '@/lib/i18n'
import {
  formatPercent,
  savingsRate,
  savingsRateChange,
  reportBucketRange,
  reportTransactionsLink,
  type ReportSnapshot,
} from './report-domain'
import type { Currency, TransactionKind } from '@/lib/database.types'

const cellClass = 'px-3 py-3 text-right whitespace-nowrap tabular-nums'
const headingClass =
  'px-3 py-3 text-right whitespace-nowrap text-xs font-medium text-muted-foreground'

function MoneyChange({
  current,
  previous,
  currency,
  relative,
}: {
  current: string
  previous: string
  currency: Currency
  relative: boolean
}) {
  const { money, language, conceal } = useLocale()
  const difference = BigInt(current) - BigInt(previous)
  const share = relative
    ? formatPercent(difference, BigInt(previous), language)
    : null
  return (
    <div className="space-y-1">
      <p>
        {difference > 0n ? '+' : ''}
        {money(difference.toString(), currency)}
      </p>
      {share !== null && (
        <p className="text-xs text-muted-foreground">
          {difference > 0n ? '+' : ''}
          {conceal(share)}
        </p>
      )}
    </div>
  )
}

export function ComparisonTable({
  report,
  previousRange,
}: {
  report: ReportSnapshot
  previousRange: DateRange | null
}) {
  const { t, money, date, language, number, conceal } = useLocale()
  const { current, previous, currency } = report
  const metrics: { key: 'income' | 'expenses' | 'net'; label: Message }[] = [
    { key: 'income', label: 'Income' },
    { key: 'expenses', label: 'Expenses' },
    { key: 'net', label: 'Net balance' },
  ]
  return (
    <Card className="min-w-0 space-y-3">
      <h2 className="font-semibold">{t('Period comparison')}</h2>
      {previous && previousRange ? (
        <>
          <p className="text-xs text-muted-foreground">
            {t('Previous period {from} to {to}', {
              from: date(previousRange.from ?? previousRange.to),
              to: date(previousRange.to),
            })}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th
                    scope="col"
                    className="px-3 py-3 text-left text-xs text-muted-foreground"
                  >
                    {t('Metric')}
                  </th>
                  <th scope="col" className={headingClass}>
                    {t('Current period')}
                  </th>
                  <th scope="col" className={headingClass}>
                    {t('Previous period')}
                  </th>
                  <th scope="col" className={headingClass}>
                    {t('Change')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {metrics.map((metric) => (
                  <tr key={metric.key}>
                    <th
                      scope="row"
                      className="px-3 py-3 text-left font-medium whitespace-nowrap"
                    >
                      {t(metric.label)}
                    </th>
                    <td className={cellClass}>
                      {money(current[metric.key], currency)}
                    </td>
                    <td className={cellClass}>
                      {money(previous[metric.key], currency)}
                    </td>
                    <td className={cellClass}>
                      <MoneyChange
                        current={current[metric.key]}
                        previous={previous[metric.key]}
                        currency={currency}
                        relative={metric.key !== 'net'}
                      />
                    </td>
                  </tr>
                ))}
                <tr>
                  <th
                    scope="row"
                    className="px-3 py-3 text-left font-medium whitespace-nowrap"
                  >
                    {t('Cash flow savings rate')}
                  </th>
                  <td className={cellClass}>
                    {conceal(savingsRate(current, language) ?? t('N/A'))}
                  </td>
                  <td className={cellClass}>
                    {conceal(savingsRate(previous, language) ?? t('N/A'))}
                  </td>
                  <td className={cellClass}>
                    {conceal(
                      savingsRateChange(current, previous, language) ??
                        t('N/A'),
                    )}
                  </td>
                </tr>
                <tr>
                  <th
                    scope="row"
                    className="px-3 py-3 text-left font-medium whitespace-nowrap"
                  >
                    {t('Transactions')}
                  </th>
                  <td className={cellClass}>{number(current.count)}</td>
                  <td className={cellClass}>{number(previous.count)}</td>
                  <td className={cellClass}>
                    {current.count > previous.count ? '+' : ''}
                    {number(current.count - previous.count)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            {t(
              'Percentage changes for income and expenses require a positive previous total. The cash flow savings rate change is expressed in percentage points (pp).',
            )}
          </p>
        </>
      ) : (
        <p className="py-5 text-sm text-muted-foreground">
          {t(
            'Choose a bounded date range to compare it with a previous period.',
          )}
        </p>
      )}
    </Card>
  )
}

export function TrendTable({
  report,
  range,
}: {
  report: ReportSnapshot
  range: DateRange
}) {
  const { t, money, chartLabel, language, number, conceal } = useLocale()
  return (
    <Card className="min-w-0 space-y-3">
      <h2 className="font-semibold">
        {t(
          report.granularity === 'month'
            ? 'Monthly report details'
            : 'Yearly report details',
        )}
      </h2>
      {report.trend.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th
                  scope="col"
                  className="px-3 py-3 text-left text-xs text-muted-foreground"
                >
                  {t('Period')}
                </th>
                {(
                  [
                    'Income',
                    'Expenses',
                    'Net balance',
                    'Cash flow savings rate',
                    'Transactions',
                  ] as const
                ).map((label) => (
                  <th key={label} scope="col" className={headingClass}>
                    {t(label)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {report.trend.map((row) => (
                <tr key={row.date}>
                  <th
                    scope="row"
                    className="px-3 py-3 text-left font-medium whitespace-nowrap"
                  >
                    <Link
                      className="text-primary hover:underline"
                      to={reportTransactionsLink(
                        reportBucketRange(row.date, report.granularity, range),
                      )}
                    >
                      {chartLabel(chartDate(row.date), report.granularity)}
                    </Link>
                  </th>
                  <td className={cellClass}>
                    {money(row.income, report.currency)}
                  </td>
                  <td className={cellClass}>
                    {money(row.expenses, report.currency)}
                  </td>
                  <td className={cellClass}>
                    {money(row.net, report.currency)}
                  </td>
                  <td className={cellClass}>
                    {conceal(savingsRate(row, language) ?? t('N/A'))}
                  </td>
                  <td className={cellClass}>{number(row.count)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-border font-semibold">
              <tr>
                <th scope="row" className="px-3 py-3 text-left">
                  {t('Total')}
                </th>
                <td className={cellClass}>
                  {money(report.current.income, report.currency)}
                </td>
                <td className={cellClass}>
                  {money(report.current.expenses, report.currency)}
                </td>
                <td className={cellClass}>
                  {money(report.current.net, report.currency)}
                </td>
                <td className={cellClass}>
                  {conceal(savingsRate(report.current, language) ?? t('N/A'))}
                </td>
                <td className={cellClass}>{number(report.current.count)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <p className="py-5 text-sm text-muted-foreground">
          {t('No report rows for the selected period.')}
        </p>
      )}
    </Card>
  )
}

export function CategoryBreakdown({
  report,
  kind,
  range,
}: {
  report: ReportSnapshot
  kind: TransactionKind
  range: DateRange
}) {
  const { t, money, language, count, conceal, privateAmounts } = useLocale()
  const categories = report.categories.filter(
    (category) => category.kind === kind,
  )
  const total = BigInt(
    report.current[kind === 'expense' ? 'expenses' : 'income'],
  )
  return (
    <Card className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">
          {t(
            kind === 'expense' ? 'Expenses by category' : 'Income by category',
          )}
        </h2>
        <span className="break-all text-sm font-semibold tabular-nums">
          {money(total.toString(), report.currency)}
        </span>
      </div>
      {categories.length ? (
        <ul className="space-y-4">
          {categories.map((category) => {
            const percentage =
              formatPercent(BigInt(category.amount), total, language) ?? '0.00%'
            const barWidth =
              formatPercent(BigInt(category.amount), total) ?? '0.00%'
            return (
              <li key={category.id} className="space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      to={reportTransactionsLink(range, category)}
                      className="break-words text-sm font-medium text-primary hover:underline"
                    >
                      {category.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {count(category.count)}
                    </p>
                  </div>
                  <div className="ml-auto text-right">
                    <p className="break-all text-sm font-semibold tabular-nums">
                      {money(category.amount, report.currency)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t(
                        kind === 'expense'
                          ? '{percentage} of expenses'
                          : '{percentage} of income',
                        { percentage: conceal(percentage) },
                      )}
                    </p>
                  </div>
                </div>
                {!privateAmounts && (
                  <div
                    aria-hidden="true"
                    className="h-2 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className={`h-full rounded-full ${kind === 'expense' ? 'bg-destructive' : 'bg-primary'}`}
                      style={{ width: barWidth }}
                    />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="py-6 text-sm text-muted-foreground">
          {t(
            kind === 'expense'
              ? 'No expense categories with recorded activity.'
              : 'No income categories with recorded activity.',
          )}
        </p>
      )}
    </Card>
  )
}
