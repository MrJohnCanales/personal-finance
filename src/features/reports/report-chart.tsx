import { useLocale } from '@/app/locale-context'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card } from '@/components/ui/card'
import { chartDate, type DateRange } from '@/lib/financial-period'
import {
  reportBucketRange,
  reportTransactionsLink,
  type ReportSnapshot,
} from './report-domain'

type TrendPoint = ReportSnapshot['trend'][number]
const tickStyle = { fill: 'var(--muted-foreground)', fontSize: 11 }

export function ReportTrendChart({
  report,
  range,
}: {
  report: ReportSnapshot
  range: DateRange
}) {
  const { t, money, chartLabel, locale } = useLocale()
  const navigate = useNavigate()
  const [chosenPeriod, setChosenPeriod] = useState('')
  const selected =
    report.trend.find((point) => point.date === chosenPeriod) ?? report.trend[0]
  const linkFor = (point: TrendPoint) =>
    reportTransactionsLink(
      reportBucketRange(point.date, report.granularity, range),
    )
  // Keep the exact string totals for labels and tooltips. Numeric conversions
  // are exclusively used for the coordinate system of the chart.
  const plot = report.trend.map((point) => ({
    ...point,
    time: chartDate(point.date),
    incomePlot: Number(point.income),
    expensePlot: Number(point.expenses),
    netPlot: Number(point.net),
  }))
  return (
    <Card className="min-w-0 space-y-4">
      <div>
        <h2 className="font-semibold">
          {t(
            report.granularity === 'month'
              ? 'Monthly income, expenses and net balance'
              : 'Yearly income, expenses and net balance',
          )}
        </h2>
        <p className="text-xs text-muted-foreground">
          {report.currency} - {t('Periods with recorded activity')}
        </p>
      </div>
      {plot.length ? (
        <>
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm bg-primary" />
              {t('Income')}
            </span>
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm bg-destructive" />
              {t('Expenses')}
            </span>
            <span className="flex items-center gap-2">
              <span className="h-0.5 w-4 bg-foreground" />
              {t('Net balance')}
            </span>
          </div>
          <ResponsiveContainer
            width="100%"
            height={300}
            minWidth={0}
            className="cursor-pointer"
          >
            <ComposedChart
              data={plot}
              margin={{ top: 8, right: 8, bottom: 8, left: 0 }}
              accessibilityLayer
              onClick={(state) => {
                const index = state.activeTooltipIndex
                if (index !== undefined && report.trend[Number(index)])
                  navigate(linkFor(report.trend[Number(index)]))
              }}
            >
              <CartesianGrid
                stroke="var(--border)"
                vertical={false}
                strokeDasharray="3 3"
              />
              <XAxis
                dataKey="time"
                tickFormatter={(value) =>
                  chartLabel(Number(value), report.granularity)
                }
                tick={tickStyle}
                tickLine={false}
                minTickGap={26}
              />
              <YAxis
                tickFormatter={(value) =>
                  Intl.NumberFormat(locale, {
                    notation: 'compact',
                    maximumFractionDigits: 1,
                  }).format(Number(value) / 100)
                }
                tick={tickStyle}
                tickLine={false}
                width={56}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null
                  const point = payload[0].payload as TrendPoint
                  return (
                    <div className="space-y-1 rounded-lg border border-border bg-card p-3 text-xs shadow-md">
                      <p className="font-semibold">
                        {chartLabel(chartDate(point.date), report.granularity)}
                      </p>
                      <p>
                        {t('Income')} {money(point.income, report.currency)}
                      </p>
                      <p>
                        {t('Expenses')} {money(point.expenses, report.currency)}
                      </p>
                      <p>
                        {t('Net {amount}', {
                          amount: money(point.net, report.currency),
                        })}
                      </p>
                    </div>
                  )
                }}
              />
              <Bar
                dataKey="incomePlot"
                name={t('Income')}
                fill="var(--primary)"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
                isAnimationActive={false}
              />
              <Bar
                dataKey="expensePlot"
                name={t('Expenses')}
                fill="var(--destructive)"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
                isAnimationActive={false}
              />
              <Line
                dataKey="netPlot"
                name={t('Net balance')}
                type="linear"
                stroke="var(--foreground)"
                strokeWidth={2.5}
                dot={{ r: 3 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
          {selected && (
            <div className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
              <label className="min-w-0 flex-1 space-y-1.5 text-sm font-medium">
                <span>{t('Explore report period')}</span>
                <select
                  className="min-h-11 w-full rounded-xl border border-border bg-card px-3"
                  value={selected.date}
                  onChange={(event) => setChosenPeriod(event.target.value)}
                >
                  {report.trend.map((point) => (
                    <option key={point.date} value={point.date}>
                      {chartLabel(chartDate(point.date), report.granularity)}
                    </option>
                  ))}
                </select>
              </label>
              <Link
                className="inline-flex min-h-11 items-center rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground"
                to={linkFor(selected)}
              >
                {t('View transactions')}
              </Link>
            </div>
          )}
        </>
      ) : (
        <div className="grid min-h-52 place-items-center rounded-lg bg-muted/40 p-5 text-center text-sm text-muted-foreground">
          {t('No recorded activity in the selected period.')}
        </div>
      )}
    </Card>
  )
}
