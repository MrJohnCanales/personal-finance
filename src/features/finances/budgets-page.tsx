import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useOutletContext } from 'react-router'
import { Card } from '@/components/ui/card'
import { Field, ErrorNotice } from '@/components/ui/form-controls'
import { inputClass } from '@/components/ui/form-controls'
import { useLocale } from '@/app/locale-context'
import type { Budget } from '@/lib/database.types'
import { decimalAmount } from '@/lib/money'
import { localToday } from '@/lib/financial-period'
import { formatPercent } from '@/features/reports/report-domain'
import {
  categoryKey,
  listCategories,
} from '@/features/transactions/transaction-data'
import type { Category } from '@/features/transactions/transaction-domain'
import {
  budgetSchema,
  compareBudgetUsage,
  progressWidth,
  type BudgetValues,
} from './finance-domain'
import {
  financeKey,
  listFinance,
  loadSpending,
  saveBudget,
  spendingKey,
} from './finance-data'
import { useFinanceEditor } from './finance-editor'
import {
  CategoryOptions,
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

function BudgetForm({
  record,
  month,
  categories,
  onSave,
  onCancel,
  pending,
  error,
}: {
  record?: Budget
  month: string
  categories: Category[]
  onSave: (values: BudgetValues) => void
  onCancel: () => void
  pending: boolean
  error?: string
}) {
  const { t, language } = useLocale()
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<BudgetValues>({
    resolver: zodResolver(budgetSchema(language)),
    defaultValues: {
      category_id: record?.category_id ?? '',
      currency: record?.currency ?? 'NIO',
      month: record?.month.slice(0, 7) ?? month,
      amount: record ? decimalAmount(record.limit_minor) : '',
    },
  })
  return (
    <FormCard
      dirty={isDirty}
      title={record ? 'Edit budget' : 'New budget'}
      onSubmit={handleSubmit(onSave)}
      onCancel={onCancel}
      pending={pending}
      error={error}
    >
      <Field label={t('Category')} error={errors.category_id?.message}>
        <select {...register('category_id')} className={inputClass}>
          <CategoryOptions categories={categories} kind="expense" />
        </select>
      </Field>
      <CurrencyField>
        <select {...register('currency')} className={inputClass}>
          <CurrencyOptions />
        </select>
      </CurrencyField>
      <Field label={t('Month')} error={errors.month?.message}>
        <input
          {...register('month')}
          type="month"
          className={inputClass}
          readOnly
        />
      </Field>
      <Field label={t('Budget limit')} error={errors.amount?.message}>
        <input
          {...register('amount')}
          inputMode="decimal"
          className={inputClass}
          placeholder="0.00"
        />
      </Field>
    </FormCard>
  )
}

export function BudgetsPage() {
  const owner = useOutletContext<string>(),
    { t, money, language, conceal, privateAmounts } = useLocale()
  const [month, setMonth] = useState(localToday().slice(0, 7))
  const categories = useQuery({
    queryKey: categoryKey(owner),
    queryFn: ({ signal }) => listCategories(owner, signal),
  })
  const budgets = useQuery({
    queryKey: financeKey(owner, 'budgets'),
    queryFn: ({ signal }) => listFinance(owner, 'budgets', signal),
  })
  const spending = useQuery({
    queryKey: spendingKey(owner, month),
    queryFn: ({ signal }) => loadSpending(owner, month, signal),
  })
  const editor = useFinanceEditor<Budget, BudgetValues>(
    owner,
    'budgets',
    (values, record, undo) =>
      saveBudget(owner, values, record?.id, ...(undo ? ([undo] as const) : [])),
  )
  const rows = (budgets.data ?? [])
    .filter((row) => row.month === month + '-01')
    .map((row) => ({
      ...row,
      limit: BigInt(row.limit_minor),
      spent: spending.data?.find((item) => item.id === row.id)?.spent,
    }))
    .sort(compareBudgetUsage)
  const expenseCategories =
    categories.data?.filter((row) => row.kind === 'expense') ?? []
  const busy = !!(editor.editing || editor.deleting)
  return (
    <div className="space-y-5">
      <SectionHeading
        title="Monthly budgets"
        description="Set monthly limits for expense categories in each currency."
        action="New budget"
        onAdd={editor.add}
        disabled={busy || !expenseCategories.length}
      />
      <RecordFeedback message={editor.feedback} />
      <Card>
        <label className="block max-w-xs space-y-1.5 text-sm font-medium">
          <span>{t('Month')}</span>
          <input
            type="month"
            value={month}
            disabled={busy}
            onChange={(event) => {
              if (/^\d{4}-(0[1-9]|1[0-2])$/.test(event.target.value))
                setMonth(event.target.value)
            }}
            className={inputClass}
          />
        </label>
      </Card>
      {categories.isError && (
        <ErrorNotice
          message={categories.error.message}
          retry={() => void categories.refetch()}
        />
      )}
      {categories.isSuccess && !expenseCategories.length && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-primary/30 bg-primary/5">
          <p className="text-sm text-muted-foreground">
            {t('Create an expense category before adding a budget.')}
          </p>
          <Link
            to="/transactions/categories"
            className="text-sm font-semibold text-primary hover:underline"
          >
            {t('Manage categories')}
          </Link>
        </Card>
      )}
      {editor.editing && categories.data && (
        <BudgetForm
          key={editor.editing === 'new' ? 'new' : editor.editing.id}
          record={editor.editing === 'new' ? undefined : editor.editing}
          month={month}
          categories={categories.data}
          onSave={editor.mutation.mutate}
          onCancel={editor.cancel}
          pending={editor.mutation.isPending}
          error={editor.mutation.error?.message}
        />
      )}
      {editor.deleting && (
        <DeleteConfirmation
          onCancel={editor.cancel}
          onConfirm={editor.confirmDelete}
          pending={editor.removal.isPending}
          error={editor.removal.error?.message}
        />
      )}
      {spending.isError && (
        <ErrorNotice
          message={spending.error.message}
          retry={() => void spending.refetch()}
        />
      )}
      {budgets.isPending ? (
        <LoadingRecords />
      ) : budgets.isError ? (
        <ErrorNotice
          message={budgets.error.message}
          retry={() => void budgets.refetch()}
        />
      ) : !rows.length ? (
        <EmptyRecords
          message="No budgets for this month."
          description="Set a monthly limit for an expense category."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((row) => {
            const name =
              categories.data?.find(
                (category) => category.id === row.category_id,
              )?.name ?? t('Category')
            const spent = row.spent === undefined ? null : BigInt(row.spent)
            const limit = row.limit
            const remaining = spent === null ? null : limit - spent
            return (
              <Card key={row.id} className="space-y-4 min-w-0">
                <h3 className="font-semibold break-words">{name}</h3>
                {remaining !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p
                        className={`text-sm ${remaining < 0n ? 'text-destructive' : 'text-muted-foreground'}`}
                      >
                        {t(remaining < 0n ? 'Over budget' : 'Remaining')}
                      </p>
                      <p
                        className={`break-words text-2xl font-semibold tracking-tight tabular-nums ${remaining < 0n ? 'text-destructive' : ''}`}
                      >
                        {money(
                          remaining < 0n ? -remaining : remaining,
                          row.currency,
                        )}
                      </p>
                    </div>
                    {spent !== null && (
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${remaining < 0n ? 'bg-destructive/10 text-destructive' : 'bg-muted text-primary'}`}
                      >
                        {conceal(
                          formatPercent(spent, limit, language) ?? '0.00%',
                        )}
                      </span>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="break-all text-sm text-muted-foreground">
                    {t('Spent')}{' '}
                    {spent === null ? '—' : money(spent, row.currency)}
                  </p>
                  <p className="text-sm text-muted-foreground break-all">
                    {t('Budget limit')} {money(limit, row.currency)}
                  </p>
                </div>
                {spent !== null && !privateAmounts && (
                  <div
                    aria-hidden="true"
                    className="h-2 rounded-full bg-muted overflow-hidden"
                  >
                    <div
                      className={`h-full rounded-full ${spent > limit ? 'bg-destructive' : 'bg-primary'}`}
                      style={{ width: progressWidth(spent, limit) }}
                    />
                  </div>
                )}
                <RecordActions
                  name={name}
                  disabled={busy}
                  onEdit={() => editor.edit(row)}
                  onDelete={() => editor.requestDelete(row)}
                />
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
