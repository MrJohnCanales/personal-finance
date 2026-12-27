import { Card } from '@/components/ui/card'
import { chartDate, chartLabel, type DateRange } from '@/lib/financial-period'
import { formatMoney } from '@/lib/money'
import {
  formatPercent,
  savingsRate,
  savingsRateChange,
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
  const difference = BigInt(current) - BigInt(previous)
  const share = relative ? formatPercent(difference, BigInt(previous)) : null
  return (
    <div className="space-y-1">
      <p>
        {difference > 0n ? '+' : ''}
        {formatMoney(difference.toString(), currency)}
      </p>
      {share !== null && (
        <p className="text-xs text-muted-foreground">
          {difference > 0n ? '+' : ''}
          {share}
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
  const { current, previous, currency } = report
  const metrics: { key: 'income' | 'expenses' | 'net'; label: string }[] = [
    { key: 'income', label: 'Income' },
    { key: 'expenses', label: 'Expenses' },
    { key: 'net', label: 'Net balance' },
  ]
  return (
    <Card className="min-w-0 space-y-3">
      <h2 className="font-semibold">Period comparison</h2>
      {previous && previousRange ? (
        <>
          <p className="text-xs text-muted-foreground">
            Previous period {previousRange.from} to {previousRange.to}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th
                    scope="col"
                    className="px-3 py-3 text-left text-xs text-muted-foreground"
                  >
                    Metric
                  </th>
                  <th scope="col" className={headingClass}>
                    Current period
                  </th>
                  <th scope="col" className={headingClass}>
                    Previous period
                  </th>
                  <th scope="col" className={headingClass}>
                    Change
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
                      {metric.label}
                    </th>
                    <td className={cellClass}>
                      {formatMoney(current[metric.key], currency)}
                    </td>
                    <td className={cellClass}>
                      {formatMoney(previous[metric.key], currency)}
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
                    Savings rate
                  </th>
                  <td className={cellClass}>{savingsRate(current) ?? 'N/A'}</td>
                  <td className={cellClass}>
                    {savingsRate(previous) ?? 'N/A'}
                  </td>
                  <td className={cellClass}>
                    {savingsRateChange(current, previous) ?? 'N/A'}
                  </td>
                </tr>
                <tr>
                  <th
                    scope="row"
                    className="px-3 py-3 text-left font-medium whitespace-nowrap"
                  >
                    Transactions
                  </th>
                  <td className={cellClass}>{current.count}</td>
                  <td className={cellClass}>{previous.count}</td>
                  <td className={cellClass}>
                    {current.count > previous.count ? '+' : ''}
                    {current.count - previous.count}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            Percentage changes for income and expenses require a positive
            previous total. Savings rate change is expressed in percentage
            points (pp).
          </p>
        </>
      ) : (
        <p className="py-5 text-sm text-muted-foreground">
          Choose a bounded date range to compare it with a previous period.
        </p>
      )}
    </Card>
  )
}

export function TrendTable({ report }: { report: ReportSnapshot }) {
  return (
    <Card className="min-w-0 space-y-3">
      <h2 className="font-semibold">
        {report.granularity === 'month' ? 'Monthly' : 'Yearly'} report details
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
                  Period
                </th>
                {[
                  'Income',
                  'Expenses',
                  'Net balance',
                  'Savings rate',
                  'Transactions',
                ].map((label) => (
                  <th key={label} scope="col" className={headingClass}>
                    {label}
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
                    {chartLabel(chartDate(row.date), report.granularity)}
                  </th>
                  <td className={cellClass}>
                    {formatMoney(row.income, report.currency)}
                  </td>
                  <td className={cellClass}>
                    {formatMoney(row.expenses, report.currency)}
                  </td>
                  <td className={cellClass}>
                    {formatMoney(row.net, report.currency)}
                  </td>
                  <td className={cellClass}>{savingsRate(row) ?? 'N/A'}</td>
                  <td className={cellClass}>{row.count}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-border font-semibold">
              <tr>
                <th scope="row" className="px-3 py-3 text-left">
                  Total
                </th>
                <td className={cellClass}>
                  {formatMoney(report.current.income, report.currency)}
                </td>
                <td className={cellClass}>
                  {formatMoney(report.current.expenses, report.currency)}
                </td>
                <td className={cellClass}>
                  {formatMoney(report.current.net, report.currency)}
                </td>
                <td className={cellClass}>
                  {savingsRate(report.current) ?? 'N/A'}
                </td>
                <td className={cellClass}>{report.current.count}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <p className="py-5 text-sm text-muted-foreground">
          No report rows for the selected period.
        </p>
      )}
    </Card>
  )
}

export function CategoryBreakdown({
  report,
  kind,
}: {
  report: ReportSnapshot
  kind: TransactionKind
}) {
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
          {kind === 'expense' ? 'Expenses' : 'Income'} by category
        </h2>
        <span className="break-all text-sm font-semibold tabular-nums">
          {formatMoney(total.toString(), report.currency)}
        </span>
      </div>
      {categories.length ? (
        <ul className="space-y-4">
          {categories.map((category) => {
            const percentage =
              formatPercent(BigInt(category.amount), total) ?? '0.00%'
            return (
              <li key={category.id} className="space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium">
                      {category.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {category.count}{' '}
                      {category.count === 1 ? 'transaction' : 'transactions'}
                    </p>
                  </div>
                  <div className="ml-auto text-right">
                    <p className="break-all text-sm font-semibold tabular-nums">
                      {formatMoney(category.amount, report.currency)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {percentage} of{' '}
                      {kind === 'expense' ? 'expenses' : 'income'}
                    </p>
                  </div>
                </div>
                <div
                  aria-hidden="true"
                  className="h-2 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className={`h-full rounded-full ${kind === 'expense' ? 'bg-destructive' : 'bg-primary'}`}
                    style={{ width: percentage }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="py-6 text-sm text-muted-foreground">
          No {kind} categories with recorded activity.
        </p>
      )}
    </Card>
  )
}
