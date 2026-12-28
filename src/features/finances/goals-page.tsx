import { useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useOutletContext } from 'react-router'
import { Target } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Field, ErrorNotice } from '@/components/ui/form-controls'
import { inputClass } from '@/components/ui/form-controls'
import { useLocale } from '@/app/locale-context'
import type { SavingsGoal } from '@/lib/database.types'
import { decimalAmount } from '@/lib/money'
import { formatPercent } from '@/features/reports/report-domain'
import { goalSchema, progressWidth, type GoalValues } from './finance-domain'
import { financeKey, listFinance, saveGoal } from './finance-data'
import { useFinanceEditor } from './finance-editor'
import {
  CurrencyField,
  CurrencyOptions,
  DeleteConfirmation,
  EmptyRecords,
  FormCard,
  LoadingRecords,
  RecordActions,
  RecordFeedback,
  SectionHeading,
} from './finance-ui'

function GoalForm({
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
    formState: { errors },
  } = useForm<GoalValues>({
    resolver: zodResolver(goalSchema(language)),
    defaultValues: {
      name: record?.name ?? '',
      currency: record?.currency ?? 'NIO',
      target: record ? decimalAmount(record.target_minor) : '',
      saved: decimalAmount(record?.saved_minor ?? 0),
      target_date: record?.target_date ?? '',
    },
  })
  return (
    <FormCard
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
          <CurrencyOptions />
        </select>
      </CurrencyField>
      <Field label={t('Target amount')} error={errors.target?.message}>
        <input
          {...register('target')}
          inputMode="decimal"
          className={inputClass}
        />
      </Field>
      <Field label={t('Saved amount')} error={errors.saved?.message}>
        <input
          {...register('saved')}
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
export function GoalsPage() {
  const owner = useOutletContext<string>(),
    { t, money, date, language } = useLocale()
  const goals = useQuery({
    queryKey: financeKey(owner, 'savings_goals'),
    queryFn: ({ signal }) => listFinance(owner, 'savings_goals', signal),
  })
  const editor = useFinanceEditor<SavingsGoal, GoalValues>(
    owner,
    'savings_goals',
    (values, record) => saveGoal(owner, values, record?.id),
  )
  const busy = !!(editor.editing || editor.deleting)
  return (
    <div className="space-y-5">
      <SectionHeading
        title="Savings goals"
        description="Savings goals track manually allocated savings and do not change account balances."
        action="New savings goal"
        disabled={busy}
        onAdd={editor.add}
      />
      <RecordFeedback message={editor.feedback} />
      {editor.editing && (
        <GoalForm
          key={editor.editing === 'new' ? 'new' : editor.editing.id}
          record={editor.editing === 'new' ? undefined : editor.editing}
          onSave={editor.mutation.mutate}
          onCancel={editor.cancel}
          pending={editor.mutation.isPending}
          error={editor.mutation.error?.message}
        />
      )}
      {editor.deleting && (
        <DeleteConfirmation
          onCancel={editor.cancel}
          onConfirm={() => editor.removal.mutate(editor.deleting!.id)}
          pending={editor.removal.isPending}
          error={editor.removal.error?.message}
        />
      )}
      {goals.isPending ? (
        <LoadingRecords />
      ) : goals.isError ? (
        <ErrorNotice
          message={goals.error.message}
          retry={() => void goals.refetch()}
        />
      ) : !goals.data.length ? (
        <EmptyRecords
          message="No savings goals yet."
          description="Set a target and track how much you save toward it."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {goals.data.map((goal) => {
            const saved = BigInt(goal.saved_minor),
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
                    {money(target, goal.currency)}
                  </p>
                </div>
                <div
                  aria-hidden="true"
                  className="h-2 rounded-full bg-muted overflow-hidden"
                >
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: progressWidth(saved, target) }}
                  />
                </div>
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <p className="text-primary font-semibold">
                    {formatPercent(saved, target, language)}
                  </p>
                  <p className="text-muted-foreground">
                    {saved >= target
                      ? t('Goal reached')
                      : `${t('Remaining')} ${money(target - saved, goal.currency)}`}
                  </p>
                </div>
                <RecordActions
                  name={goal.name}
                  disabled={busy}
                  onEdit={() => editor.edit(goal)}
                  onDelete={() => editor.requestDelete(goal)}
                />
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
