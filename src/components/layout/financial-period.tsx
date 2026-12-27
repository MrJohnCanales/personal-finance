import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarDays } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button, Field, inputClass } from '@/components/ui/form-controls'
import {
  customRangeSchema,
  presetRange,
  type CustomRange,
  type DateRange,
  type Period,
} from '@/lib/financial-period'

const options: { value: Period; label: string }[] = [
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
}: {
  range: DateRange
  onChange: (range: DateRange, period: Period) => void
  label?: string
  ariaLabel: string
}) {
  const [period, setPeriod] = useState<Period>('this-month')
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
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-primary">
            <CalendarDays size={20} aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-semibold">{label}</h2>
            <p className="text-xs text-muted-foreground">
              {range.from ?? 'All recorded dates'} to {range.to}
            </p>
          </div>
        </div>
        <label className="flex w-full min-w-0 items-center gap-2 text-sm sm:w-auto">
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
                {option.label}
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
          <Field label="From date" error={errors.from?.message}>
            <input type="date" className={inputClass} {...register('from')} />
          </Field>
          <Field label="To date" error={errors.to?.message}>
            <input type="date" className={inputClass} {...register('to')} />
          </Field>
          <Button type="submit" variant="primary">
            Apply dates
          </Button>
        </form>
      )}
    </Card>
  )
}
