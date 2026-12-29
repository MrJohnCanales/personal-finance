import { useLocale } from '@/app/locale-context'
import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarDays } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button, Field, inputClass } from '@/components/ui/form-controls'
import type { Message } from '@/lib/i18n'
import {
  customRangeSchema,
  presetRange,
  type CustomRange,
  type DateRange,
  type Period,
} from '@/lib/financial-period'

const options: { value: Period; label: Message }[] = [
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'this-year', label: 'This year' },
  { value: 'all-time', label: 'All time' },
  { value: 'custom', label: 'Custom range' },
]

export function FinancialPeriod({
  range,
  onChange,
  label = 'Overview period',
  ariaLabel,
  children,
  initialPeriod = 'this-month',
}: {
  range: DateRange
  onChange: (range: DateRange, period: Period) => void
  label?: Message
  ariaLabel: string
  children?: ReactNode
  initialPeriod?: Period
}) {
  const { t, date, locale } = useLocale()
  const [period, setPeriod] = useState<Period>(initialPeriod)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CustomRange>({
    resolver: zodResolver(customRangeSchema),
    defaultValues: { from: range.from ?? range.to, to: range.to },
  })
  return (
    <Card
      className={
        children
          ? `grid gap-3 xl:grid-cols-2 xl:gap-5 ${period === 'custom' ? 'xl:items-start' : 'xl:items-end'}`
          : undefined
      }
    >
      <div className="min-w-0 space-y-3">
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,8.5rem)] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-muted text-primary sm:grid">
              <CalendarDays size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold sm:text-base">{t(label)}</h2>
              <p className="text-xs text-muted-foreground">
                {range.from
                  ? new Intl.DateTimeFormat(locale, {
                      dateStyle: 'medium',
                      timeZone: 'UTC',
                    }).formatRange(
                      new Date(`${range.from}T00:00:00Z`),
                      new Date(`${range.to}T00:00:00Z`),
                    )
                  : t('Through {to}', { to: date(range.to) })}
              </p>
            </div>
          </div>
          <label className="flex min-w-0 items-center gap-2 text-sm sm:w-auto">
            <span className="sr-only">{ariaLabel}</span>
            <select
              className={inputClass}
              value={period}
              onChange={(event) => {
                const next = options.find(
                  (option) => option.value === event.target.value,
                )?.value
                if (!next) return
                setPeriod(next)
                if (next !== 'custom') {
                  const dates = presetRange(next)
                  reset({ from: dates.from ?? dates.to, to: dates.to })
                  onChange(dates, next)
                }
              }}
            >
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.label)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {period === 'custom' && (
          <form
            className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
            onSubmit={handleSubmit((dates) => onChange(dates, 'custom'))}
            noValidate
          >
            <Field label={t('From date')} error={errors.from?.message}>
              <input type="date" className={inputClass} {...register('from')} />
            </Field>
            <Field label={t('To date')} error={errors.to?.message}>
              <input type="date" className={inputClass} {...register('to')} />
            </Field>
            <Button type="submit" variant="primary">
              {t('Apply dates')}
            </Button>
          </form>
        )}
      </div>
      {children && (
        <div className="min-w-0 border-t border-border pt-3 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-5">
          {children}
        </div>
      )}
    </Card>
  )
}
