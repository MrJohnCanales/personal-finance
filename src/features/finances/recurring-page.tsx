import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useOutletContext } from 'react-router'
import { Card } from '@/components/ui/card'
import { Button, Field, ErrorNotice } from '@/components/ui/form-controls'
import { inputClass } from '@/components/ui/form-controls'
import { useLocale } from '@/app/locale-context'
import { useRecordUndo } from '@/app/use-record-undo'
import type { Account, RecurringTransaction } from '@/lib/database.types'
import { decimalAmount } from '@/lib/money'
import { localToday } from '@/lib/financial-period'
import {
  categoryKey,
  listCategories,
  transactionKey,
} from '@/features/transactions/transaction-data'
import type { Category } from '@/features/transactions/transaction-domain'
import { recurringSchema, type RecurringValues } from './finance-domain'
import {
  financeKey,
  generateRecurring,
  listAccounts,
  listFinance,
  saveRecurring,
  setRecurringActive,
} from './finance-data'
import { useFinanceEditor } from './finance-editor'
import {
  AccountOptions,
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

function RecurringForm({
  record,
  categories,
  accounts,
  onSave,
  onCancel,
  pending,
  error,
}: {
  record?: RecurringTransaction
  categories: Category[]
  accounts: Account[]
  onSave: (values: RecurringValues) => void
  onCancel: () => void
  pending: boolean
  error?: string
}) {
  const { t, language } = useLocale()
  const defaultCurrency =
    record?.currency ??
    (accounts.some((account) => account.currency === 'NIO') ? 'NIO' : 'USD')
  const defaultAccount = (currency: Account['currency']) => {
    const matches = accounts.filter((account) => account.currency === currency)
    return matches.length === 1 ? matches[0].id : ''
  }
  const {
    register,
    control,
    setValue,
    setError,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<RecurringValues>({
    resolver: zodResolver(recurringSchema(language)),
    defaultValues: {
      kind: record?.kind ?? 'expense',
      category_id: record?.category_id ?? '',
      account_id: record
        ? (record.account_id ?? '')
        : defaultAccount(defaultCurrency),
      currency: defaultCurrency,
      amount: record ? decimalAmount(record.amount_minor) : '',
      description: record?.description ?? '',
      frequency: record?.frequency ?? 'monthly',
      next_due_date: record?.next_due_date ?? localToday(),
      active: record?.active ?? true,
    },
  })
  const kind = useWatch({ control, name: 'kind' }),
    currency = useWatch({ control, name: 'currency' })
  const submit = handleSubmit((values) => {
    if (
      !categories.some(
        (category) =>
          category.id === values.category_id && category.kind === values.kind,
      )
    ) {
      setError('category_id', {
        message: 'Select a category matching the transaction type.',
      })
      return
    }
    if (
      !accounts.some(
        (account) =>
          account.id === values.account_id &&
          account.currency === values.currency,
      )
    ) {
      setError('account_id', {
        message: 'Select an account in the transaction currency.',
      })
      return
    }
    onSave(values)
  })
  return (
    <FormCard
      dirty={isDirty}
      title={
        record ? 'Edit recurring transaction' : 'New recurring transaction'
      }
      onSubmit={submit}
      onCancel={onCancel}
      pending={pending}
      error={error}
    >
      <Field label={t('Type')}>
        <select
          {...register('kind', {
            onChange: () => setValue('category_id', '', { shouldDirty: true }),
          })}
          className={inputClass}
        >
          <option value="expense">{t('Expense')}</option>
          <option value="income">{t('Income')}</option>
        </select>
      </Field>
      <Field label={t('Category')} error={errors.category_id?.message}>
        <select {...register('category_id')} className={inputClass}>
          <CategoryOptions categories={categories} kind={kind} />
        </select>
      </Field>
      <CurrencyField>
        <select
          {...register('currency', {
            onChange: (event) =>
              setValue('account_id', defaultAccount(event.target.value), {
                shouldValidate: true,
                shouldDirty: true,
              }),
          })}
          className={inputClass}
        >
          <CurrencyOptions />
        </select>
      </CurrencyField>
      <Field label={t('Financial account')} error={errors.account_id?.message}>
        <select {...register('account_id')} className={inputClass}>
          <AccountOptions accounts={accounts} currency={currency} />
        </select>
      </Field>
      {!accounts.some((account) => account.currency === currency) && (
        <Link
          to="/finances/accounts"
          className="text-sm font-semibold text-primary hover:underline"
        >
          {t('Create an account in this currency')}
        </Link>
      )}
      <Field label={t('Amount')} error={errors.amount?.message}>
        <input
          {...register('amount')}
          inputMode="decimal"
          className={inputClass}
        />
      </Field>
      <Field label={t('Frequency')}>
        <select {...register('frequency')} className={inputClass}>
          <option value="weekly">{t('Weekly')}</option>
          <option value="monthly">{t('Monthly')}</option>
        </select>
      </Field>
      <Field label={t('Next due date')} error={errors.next_due_date?.message}>
        <input
          {...register('next_due_date')}
          type="date"
          className={inputClass}
        />
      </Field>
      <Field
        label={t('Description (optional)')}
        error={errors.description?.message}
      >
        <input
          {...register('description')}
          className={inputClass}
          maxLength={500}
        />
      </Field>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" {...register('active')} className="size-5" />
        {t('Active')}
      </label>
    </FormCard>
  )
}

export function RecurringPage() {
  const owner = useOutletContext<string>(),
    { t, money, date, number, kindLabel } = useLocale(),
    queryClient = useQueryClient()
  const recurring = useQuery({
    queryKey: financeKey(owner, 'recurring_transactions'),
    queryFn: ({ signal }) =>
      listFinance(owner, 'recurring_transactions', signal),
  })
  const categories = useQuery({
    queryKey: categoryKey(owner),
    queryFn: ({ signal }) => listCategories(owner, signal),
  })
  const accounts = useQuery({
    queryKey: financeKey(owner, 'accounts'),
    queryFn: ({ signal }) => listAccounts(owner, signal),
  })
  const editor = useFinanceEditor<RecurringTransaction, RecurringValues>(
    owner,
    'recurring_transactions',
    (values, record, undo) =>
      saveRecurring(owner, values, record, ...(undo ? ([undo] as const) : [])),
  )
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: transactionKey(owner) })
  const { register: registerUndo } = useRecordUndo(owner)
  const generate = useMutation({
    mutationFn: (id?: string) => generateRecurring(owner, localToday(), id),
    onSuccess: refresh,
  })
  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      setRecurringActive(
        owner,
        id,
        active,
        ...(registerUndo ? ([registerUndo] as const) : []),
      ),
    onSuccess: refresh,
  })
  const dueCount =
    recurring.data?.filter(
      (row) =>
        row.active && row.account_id && row.next_due_date <= localToday(),
    ).length ?? 0
  const hasUnassignedDue = recurring.data?.some(
    (row) => row.active && !row.account_id && row.next_due_date <= localToday(),
  )
  const busy = !!(
    editor.editing ||
    editor.deleting ||
    generate.isPending ||
    toggle.isPending
  )
  return (
    <div className="space-y-5">
      <SectionHeading
        title="Recurring templates"
        description="Recurring generation is manual. Monthly schedules preserve their original day when possible."
        action="New recurring transaction"
        disabled={busy || !categories.data?.length || !accounts.data?.length}
        onAdd={editor.add}
      />
      <RecordFeedback message={editor.feedback} />
      <p className="text-sm text-muted-foreground">
        {t(
          'Templates with generated transactions can be paused. Delete unused templates only.',
        )}
      </p>
      <Card className="space-y-3 border-primary/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{t('Generate due transactions')}</h2>
          {dueCount > 0 && (
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              {dueCount === 1
                ? t('1 template is due')
                : t('{count} templates are due', { count: number(dueCount) })}
            </span>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {t(
            'Generate transactions through today from active templates. Generated transactions appear in transaction history.',
          )}
        </p>
        <Button
          variant="primary"
          disabled={!dueCount || busy}
          onClick={() => {
            editor.clearFeedback()
            generate.mutate(undefined)
          }}
        >
          {t(generate.isPending ? 'Generating...' : 'Generate')}
        </Button>
        {hasUnassignedDue && (
          <p className="text-sm text-muted-foreground">
            {t('Assign an account before generating transactions.')}
          </p>
        )}
        {recurring.isSuccess && dueCount === 0 && !hasUnassignedDue && (
          <p className="text-sm text-muted-foreground">
            {t('No recurring transactions are due.')}
          </p>
        )}
        {generate.isSuccess && (
          <p role="status" className="text-sm text-primary">
            {t(
              generate.data.generated === 1
                ? 'Generated {count} transaction.'
                : 'Generated {count} transactions.',
              {
                count: number(generate.data.generated),
              },
            )}{' '}
            {generate.data.remaining &&
              t('More transactions are due; run generation again.')}
          </p>
        )}
        {generate.isError && <ErrorNotice message={generate.error.message} />}
      </Card>
      {categories.isError && (
        <ErrorNotice
          message={categories.error.message}
          retry={() => void categories.refetch()}
        />
      )}
      {categories.isSuccess && !categories.data.length && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-primary/30 bg-primary/5">
          <p className="text-sm text-muted-foreground">
            {t('Select or create a category to continue.')}
          </p>
          <Link
            to="/transactions/categories"
            className="text-sm font-semibold text-primary hover:underline"
          >
            {t('Manage categories')}
          </Link>
        </Card>
      )}
      {accounts.isError && (
        <ErrorNotice
          message={accounts.error.message}
          retry={() => void accounts.refetch()}
        />
      )}
      {editor.editing && categories.data && accounts.data && (
        <RecurringForm
          key={editor.editing === 'new' ? 'new' : editor.editing.id}
          record={editor.editing === 'new' ? undefined : editor.editing}
          categories={categories.data}
          accounts={accounts.data}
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
      {toggle.isError && <ErrorNotice message={toggle.error.message} />}
      {recurring.isPending ? (
        <LoadingRecords />
      ) : recurring.isError ? (
        <ErrorNotice
          message={recurring.error.message}
          retry={() => void recurring.refetch()}
        />
      ) : !recurring.data.length ? (
        <EmptyRecords
          message="No recurring templates yet."
          description="Set up a template for income or expenses that repeat."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {[...recurring.data]
            .sort(
              (a, b) =>
                a.next_due_date.localeCompare(b.next_due_date) ||
                a.id.localeCompare(b.id),
            )
            .map((record) => {
              const category =
                categories.data?.find((item) => item.id === record.category_id)
                  ?.name ?? t('Category')
              const name = record.description || category
              const due = record.active && record.next_due_date <= localToday()
              return (
                <Card key={record.id} className="space-y-3 min-w-0">
                  <div className="flex flex-wrap justify-between gap-2">
                    <h3 className="font-semibold break-words">{name}</h3>
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${due ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200' : record.active ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}
                    >
                      {t(!record.active ? 'Paused' : due ? 'Due' : 'Upcoming')}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {category} · {kindLabel(record.kind)} ·{' '}
                    {t(record.frequency === 'weekly' ? 'Weekly' : 'Monthly')}
                  </p>
                  {!record.account_id && (
                    <p className="text-sm text-destructive">
                      {t('Assign an account before generating transactions.')}
                    </p>
                  )}
                  <p className="text-xl font-semibold break-all">
                    {money(record.amount_minor, record.currency)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t('Next due date')} {date(record.next_due_date)}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      disabled={busy}
                      onClick={() =>
                        toggle.mutate({ id: record.id, active: !record.active })
                      }
                    >
                      {t(record.active ? 'Pause' : 'Resume')}
                    </Button>
                    {record.active &&
                      record.account_id &&
                      record.next_due_date <= localToday() && (
                        <Button
                          disabled={busy}
                          onClick={() => generate.mutate(record.id)}
                        >
                          {t('Generate')}
                        </Button>
                      )}
                    <RecordActions
                      name={name}
                      disabled={busy}
                      onEdit={() => editor.edit(record)}
                      onDelete={() => editor.requestDelete(record)}
                    />
                  </div>
                </Card>
              )
            })}
        </div>
      )}
    </div>
  )
}
