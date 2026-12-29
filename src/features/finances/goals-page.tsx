import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Target } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Field, Button } from '@/components/ui/form-controls'
import { inputClass } from '@/components/ui/form-controls'
import { useLocale } from '@/app/locale-context'
import type { SavingsGoal, SavingsAllocation } from '@/lib/database.types'
import { decimalAmount } from '@/lib/money'
import { formatPercent } from '@/features/reports/report-domain'
import {
  goalSchema,
  progressWidth,
  reservedAmount,
  type GoalValues,
} from './finance-domain'
import {
  CurrencyField,
  CurrencyOptions,
  EmptyRecords,
  FormCard,
  RecordActions,
} from './finance-ui'

export function GoalForm({
  record,
  onSave,
  onCancel,
  pending,
  error,
}: {
  record?: SavingsGoal
  onSave: (values: GoalValues) => void
  onCancel: () => void
  pending: boolean
  error?: string
}) {
  const { t, language } = useLocale()
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<GoalValues>({
    resolver: zodResolver(goalSchema(language)),
    defaultValues: {
      name: record?.name ?? '',
      currency: record?.currency ?? 'NIO',
      target: record ? decimalAmount(record.target_minor) : '',
      target_date: record?.target_date ?? '',
    },
  })
  return (
    <FormCard
      dirty={isDirty}
      title={record ? 'Edit savings goal' : 'New savings goal'}
      onSubmit={handleSubmit(onSave)}
      onCancel={onCancel}
      pending={pending}
      error={error}
    >
      <Field label={t('Goal name')} error={errors.name?.message}>
        <input
          {...register('name')}
          className={inputClass}
          maxLength={80}
          autoFocus
        />
      </Field>
      <CurrencyField>
        <select {...register('currency')} className={inputClass}>
          {record && record.saved_minor > 0 ? (
            <option value={record.currency}>{record.currency}</option>
          ) : (
            <CurrencyOptions />
          )}
        </select>
      </CurrencyField>
      <Field label={t('Target amount')} error={errors.target?.message}>
        <input
          {...register('target')}
          inputMode="decimal"
          className={inputClass}
        />
      </Field>
      <Field
        label={t('Target date (optional)')}
        error={errors.target_date?.message}
      >
        <input
          {...register('target_date')}
          type="date"
          className={inputClass}
        />
      </Field>
    </FormCard>
  )
}
export function SavingsGoals({
  goals,
  allocations,
  disabled,
  onEdit,
  onDelete,
  onContribute,
}: {
  goals: SavingsGoal[]
  allocations: SavingsAllocation[]
  disabled: boolean
  onEdit: (goal: SavingsGoal) => void
  onDelete: (goal: SavingsGoal) => void
  onContribute: (goal: SavingsGoal) => void
}) {
  const { t, money, date, language, conceal, privateAmounts } = useLocale()
  if (!goals.length)
    return (
      <EmptyRecords
        message="No savings goals yet."
        description="Set a target and track how much you save toward it."
      />
    )
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {goals.map((goal) => {
        const saved = reservedAmount(allocations, goal.id),
          target = BigInt(goal.target_minor)
        return (
          <Card key={goal.id} className="min-w-0 space-y-4">
            <div className="flex gap-3 items-center">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-primary">
                <Target size={20} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="font-semibold break-words">{goal.name}</h3>
                <p className="text-xs text-muted-foreground">
                  {goal.target_date
                    ? date(goal.target_date)
                    : t('No target date')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <p className="break-all font-semibold">
                {t('Saved')} {money(saved, goal.currency)}
              </p>
              <p className="text-sm text-muted-foreground break-all">
                {t('Target amount')} {money(target, goal.currency)}
              </p>
            </div>
            {!privateAmounts && (
              <div
                aria-hidden="true"
                className="h-2 rounded-full bg-muted overflow-hidden"
              >
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: progressWidth(saved, target) }}
                />
              </div>
            )}
            <div className="flex flex-wrap justify-between gap-2 text-sm">
              <p className="text-primary font-semibold">
                {conceal(formatPercent(saved, target, language) ?? '0.00%')}
              </p>
              <p className="text-muted-foreground">
                {saved >= target
                  ? t('Goal reached')
                  : `${t('Remaining')} ${money(target - saved, goal.currency)}`}
              </p>
            </div>
            {goal.saved_minor > 0 && (
              <p className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
                {t('Previously recorded savings')}{' '}
                {money(goal.saved_minor, goal.currency)}.{' '}
                {t(
                  'Allocate existing funds to this goal to track them in account balances.',
                )}
              </p>
            )}
            <Button
              variant="primary"
              disabled={disabled}
              onClick={() => onContribute(goal)}
            >
              {t('Save towards goal')}
            </Button>
            <RecordActions
              name={goal.name}
              disabled={disabled}
              onEdit={() => onEdit(goal)}
              onDelete={() => onDelete(goal)}
            />
          </Card>
        )
      })}
    </div>
  )
}
