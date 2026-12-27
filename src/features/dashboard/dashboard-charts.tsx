import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card } from '@/components/ui/card'
import type { Currency } from '@/lib/database.types'
import {
  chartDate,
  chartLabel,
  formatMoney,
  type DashboardSnapshot,
  type DateRange,
} from './dashboard-domain'

const incomeColor = 'var(--primary)'
const expenseColor = 'var(--destructive)'
const tickStyle = { fill: 'var(--muted-foreground)', fontSize: 11 }
const tickFormat = (value: number) =>
  new Intl.NumberFormat('en', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value / 100)

type Point = DashboardSnapshot['timeline'][number]

// Recharts requires numeric coordinates. The original text amounts are retained
// for exact monetary labels, tooltips, and the data tables.
function plotPoint(point: Point) {
  return {
    ...point,
    time: chartDate(point.date),
    incomePlot: Number(point.income),
    expensePlot: Number(point.expenses),
    balancePlot: Number(point.balance),
  }
}

function ExactTooltip({
  point,
  balanceOnly = false,
}: {
  point: Point
  balanceOnly?: boolean
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-3 text-xs shadow-md">
      <p className="mb-1 font-semibold">{point.date}</p>
      {balanceOnly ? (
        <p>Balance {formatMoney(point.balance, point.currency)}</p>
      ) : (
        <>
          <p>Income {formatMoney(point.income, point.currency)}</p>
          <p>Expenses {formatMoney(point.expenses, point.currency)}</p>
        </>
      )}
    </div>
  )
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="grid min-h-52 place-items-center rounded-lg bg-muted/40 p-5 text-center text-sm text-muted-foreground">
      {message}
    </div>
  )
}

export function DashboardCharts({
  snapshot,
  currency,
  range,
}: {
  snapshot: DashboardSnapshot
  currency: Currency
  range: DateRange
}) {
  const points = snapshot.timeline.filter(
    (point) => point.currency === currency,
  )
  const summary = snapshot.summaries.find((item) => item.currency === currency)
  if (!summary) return null
  const plot = points.map(plotPoint)
  const balancePoints = [...plot]
  if (points.length || summary.opening !== '0') {
    const start = range.from ?? points[0]?.date ?? range.to
    const openingDate = new Date(chartDate(start) - 86400000)
      .toISOString()
      .slice(0, 10)
    balancePoints.unshift(
      plotPoint({
        currency,
        date: openingDate,
        income: '0',
        expenses: '0',
        balance: summary.opening,
      }),
    )
    if (balancePoints.at(-1)?.date !== range.to)
      balancePoints.push(
        plotPoint({
          currency,
          date: range.to,
          income: '0',
          expenses: '0',
          balance: summary.balance,
        }),
      )
  }
  const categories = snapshot.categories.filter(
    (category) => category.currency === currency,
  )
  const biggest = categories.length ? BigInt(categories[0].amount) : 0n
  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="min-w-0 space-y-4">
          <div>
            <h2 className="font-semibold">Income vs expenses</h2>
            <p className="text-xs text-muted-foreground">
              {currency} ·{' '}
              {snapshot.granularity === 'day'
                ? 'Daily'
                : snapshot.granularity === 'month'
                  ? 'Monthly'
                  : 'Yearly'}{' '}
              activity
            </p>
          </div>
          {plot.length ? (
            <>
              <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-2">
                  <span className="size-2.5 rounded-sm bg-primary" />
                  Income
                </span>
                <span className="flex items-center gap-2">
                  <span className="size-2.5 rounded-sm bg-destructive" />
                  Expenses
                </span>
              </div>
              <ResponsiveContainer width="100%" height={250} minWidth={0}>
                <BarChart
                  data={plot}
                  margin={{ top: 8, right: 8, bottom: 8, left: 0 }}
                  accessibilityLayer
                >
                  <CartesianGrid
                    stroke="var(--border)"
                    vertical={false}
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="time"
                    tickFormatter={(value) =>
                      chartLabel(Number(value), snapshot.granularity)
                    }
                    tick={tickStyle}
                    tickLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    tickFormatter={tickFormat}
                    tick={tickStyle}
                    tickLine={false}
                    width={56}
                  />
                  <Tooltip
                    content={({ active, payload }) =>
                      active && payload?.length ? (
                        <ExactTooltip point={payload[0].payload as Point} />
                      ) : null
                    }
                  />
                  <Bar
                    dataKey="incomePlot"
                    name="Income"
                    fill={incomeColor}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                    maxBarSize={24}
                  />
                  <Bar
                    dataKey="expensePlot"
                    name="Expenses"
                    fill={expenseColor}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                    maxBarSize={24}
                  />
                </BarChart>
              </ResponsiveContainer>
            </>
          ) : (
            <EmptyChart message="No income or expenses in this period." />
          )}
        </Card>
        <Card className="min-w-0 space-y-4">
          <div>
            <h2 className="font-semibold">Balance over time</h2>
            <p className="text-xs text-muted-foreground">
              {currency} · Cumulative recorded balance
            </p>
          </div>
          {balancePoints.length ? (
            <>
              <p className="text-xs text-muted-foreground">
                Opening balance {formatMoney(summary.opening, currency)}
              </p>
              <ResponsiveContainer width="100%" height={250} minWidth={0}>
                <LineChart
                  data={balancePoints}
                  margin={{ top: 8, right: 12, bottom: 8, left: 0 }}
                  accessibilityLayer
                >
                  <CartesianGrid
                    stroke="var(--border)"
                    vertical={false}
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="time"
                    type="number"
                    scale="time"
                    domain={['dataMin', 'dataMax']}
                    tickFormatter={(value) =>
                      chartLabel(Number(value), snapshot.granularity)
                    }
                    tick={tickStyle}
                    tickLine={false}
                    minTickGap={30}
                  />
                  <YAxis
                    tickFormatter={tickFormat}
                    tick={tickStyle}
                    tickLine={false}
                    width={56}
                  />
                  <Tooltip
                    content={({ active, payload }) =>
                      active && payload?.length ? (
                        <ExactTooltip
                          point={payload[0].payload as Point}
                          balanceOnly
                        />
                      ) : null
                    }
                  />
                  <Line
                    dataKey="balancePlot"
                    name="Balance"
                    type="stepAfter"
                    stroke={incomeColor}
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </>
          ) : (
            <EmptyChart message="No recorded balance for this period." />
          )}
        </Card>
      </div>
      {points.length > 0 && (
        <Card className="min-w-0">
          <details>
            <summary className="cursor-pointer text-sm font-semibold">
              View exact chart values
            </summary>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm tabular-nums">
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="p-2">
                      Period end
                    </th>
                    <th scope="col" className="p-2">
                      Income
                    </th>
                    <th scope="col" className="p-2">
                      Expenses
                    </th>
                    <th scope="col" className="p-2">
                      Balance
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {points.map((point) => (
                    <tr key={point.date}>
                      <th
                        scope="row"
                        className="p-2 font-medium whitespace-nowrap"
                      >
                        {point.date}
                      </th>
                      <td className="p-2 whitespace-nowrap">
                        {formatMoney(point.income, currency)}
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        {formatMoney(point.expenses, currency)}
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        {formatMoney(point.balance, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </Card>
      )}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-semibold">Expenses by category</h2>
            <p className="text-xs text-muted-foreground">
              {currency} · Selected period
            </p>
          </div>
          <p className="text-sm font-semibold tabular-nums">
            {formatMoney(summary.expenses, currency)}
          </p>
        </div>
        {categories.length ? (
          <ul className="space-y-3">
            {categories.map((category) => {
              const width =
                biggest > 0n ? (BigInt(category.amount) * 10000n) / biggest : 0n
              return (
                <li key={category.id} className="space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="min-w-0 break-words font-medium">
                      {category.name}
                    </span>
                    <span className="break-all font-semibold tabular-nums">
                      {formatMoney(category.amount, currency)}
                    </span>
                  </div>
                  <div
                    aria-hidden="true"
                    className="h-2 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Number(width) / 100}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <EmptyChart message="No expense categories with activity in this period." />
        )}
      </Card>
    </div>
  )
}
