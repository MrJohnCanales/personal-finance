import { formatExchangeRate } from '@/lib/exchange-rate'
import { useLocale } from '@/app/locale-context'
import type {
  Account,
  SavingsAllocation,
  SavingsGoal,
} from '@/lib/database.types'
import {
  AccountOptions,
  SavingsGoalOptions,
} from '@/features/finances/finance-ui'
import { reservedAmount } from '@/features/finances/finance-domain'
import { saveSavingsExpense } from '@/features/finances/finance-data'
import { z } from 'zod'
import { Link } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Plus } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { CategoryForm } from '@/features/categories/category-form'
import { cn } from '@/lib/utils'
import {
  Button,
  ErrorNotice,
  SuccessNotice,
  Field,
  inputClass,
} from '@/components/ui/form-controls'
import {
  currencies,
  decimalAmount,
  localToday,
  createTransactionSchema,
  type Category,
  type Transaction,
  type TransactionValues,
} from './transaction-domain'
import { saveTransaction, transactionKey } from './transaction-data'

export function TransactionForm({
  owner,
  categories,
  accounts,
  transaction,
  initialKind = 'expense',
  initialAccount,
  savingsMode,
  onClose,
  onSaved,
}: {
  owner: string
  categories: Category[]
  accounts: Account[]
  transaction?: Transaction
  initialKind?: TransactionValues['kind']
  initialAccount?: Account
  savingsMode?: {
    goals: SavingsGoal[]
    allocations: SavingsAllocation[]
  }
  onClose: () => void
  onSaved: () => void
}) {
  const { t, language, money } = useLocale()
  const queryClient = useQueryClient()
  const [addingCategory, setAddingCategory] = useState(false)
  const [categoryCreated, setCategoryCreated] = useState(false)
  const returnCategoryFocus = useRef(false)
  const defaultCurrency =
    transaction?.currency ??
    initialAccount?.currency ??
    (accounts.some((account) => account.currency === 'NIO') ? 'NIO' : 'USD')
  const matchingAccounts = (currency: Account['currency']) =>
    accounts.filter((account) => account.currency === currency)
  const defaultAccount = (currency: Account['currency']) => {
    const matches = matchingAccounts(currency)
    return matches.length === 1 ? matches[0].id : ''
  }
  const {
    register,
    control,
    setValue,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<TransactionValues & { goal_id?: string }>({
    resolver: zodResolver(
      createTransactionSchema(language).extend({
        goal_id: z
          .union([z.literal(''), z.uuid('Select a savings goal.')])
          .optional(),
      }),
    ),
    defaultValues: {
      kind: savingsMode ? 'expense' : (transaction?.kind ?? initialKind),
      category_id: transaction?.category_id ?? '',
      account_id: transaction
        ? (transaction.account_id ?? '')
        : (initialAccount?.id ?? defaultAccount(defaultCurrency)),
      amount: transaction ? decimalAmount(transaction.amount_minor) : '',
      currency: defaultCurrency,
      exchange_rate: transaction?.exchange_rate
        ? formatExchangeRate(transaction.exchange_rate)
        : '',
      description: transaction?.description ?? '',
      transaction_date: transaction?.transaction_date ?? localToday(),
      goal_id: transaction?.savings_goal_id ?? '',
    },
  })
  const kind = useWatch({ control, name: 'kind' })
  const currency = useWatch({ control, name: 'currency' })
  const selectedAccount = useWatch({ control, name: 'account_id' })
  const selectedGoal = useWatch({ control, name: 'goal_id' })
  const matching = categories.filter((category) => category.kind === kind)
  useEffect(() => {
    if (!addingCategory && returnCategoryFocus.current) {
      returnCategoryFocus.current = false
      setFocus('category_id')
    }
  }, [addingCategory, setFocus])
  const save = useMutation({
    mutationFn: ({
      goal_id,
      ...values
    }: TransactionValues & { goal_id?: string }) =>
      savingsMode
        ? saveSavingsExpense(
            owner,
            { ...values, kind: 'expense', goal_id: goal_id ?? '' },
            transaction?.id,
          )
        : saveTransaction(owner, values, transaction?.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: transactionKey(owner) })
      onSaved()
    },
  })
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
    if (
      savingsMode &&
      values.goal_id &&
      !savingsMode.goals.some(
        (goal) =>
          goal.id === values.goal_id && goal.currency === values.currency,
      )
    ) {
      setError('goal_id', {
        message: 'Select a savings goal in the transaction currency.',
      })
      return
    }
    save.mutate(values)
  })
  return (
    <Card className="space-y-4 border-primary/35 shadow-md">
      <h2 className="text-lg font-semibold">
        {savingsMode
          ? t(transaction ? 'Edit savings expense' : 'Pay from savings')
          : transaction
            ? t('Edit transaction')
            : t('New transaction')}
      </h2>
      {(transaction?.from_savings || savingsMode) && (
        <p className="text-sm text-muted-foreground">
          {t('Paid from savings')}
        </p>
      )}
      {addingCategory && (
        <CategoryForm
          owner={owner}
          fixedKind={kind}
          onSaved={(id) => {
            setValue('category_id', id, { shouldValidate: true })
            setCategoryCreated(true)
          }}
          onClose={() => {
            returnCategoryFocus.current = true
            setAddingCategory(false)
          }}
        />
      )}
      {categoryCreated && !addingCategory && (
        <SuccessNotice message={t('Category created.')} />
      )}
      <form onSubmit={submit} noValidate className="space-y-4">
        <fieldset
          disabled={save.isPending || addingCategory}
          className="grid gap-4 sm:grid-cols-2"
        >
          {!savingsMode && (
            <fieldset className="space-y-2 sm:col-span-2">
              <legend className="text-sm font-medium">
                {t('Income or expense')}
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {(['expense', 'income'] as const).map((value) => {
                  const Icon =
                    value === 'expense' ? ArrowUpRight : ArrowDownLeft
                  return (
                    <label
                      key={value}
                      className={cn(
                        'flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary',
                        kind === value &&
                          (value === 'expense'
                            ? 'border-destructive/50 bg-destructive/10 text-destructive'
                            : 'border-primary/50 bg-primary/10 text-primary'),
                      )}
                    >
                      <input
                        type="radio"
                        disabled={
                          transaction?.from_savings && value === 'income'
                        }
                        value={value}
                        {...register('kind', {
                          onChange: () =>
                            setValue('category_id', '', {
                              shouldValidate: false,
                            }),
                        })}
                        className="sr-only"
                      />
                      <Icon size={19} aria-hidden="true" />
                      {t(value === 'expense' ? 'Expense' : 'Income')}
                    </label>
                  )
                })}
              </div>
            </fieldset>
          )}
          <div className="space-y-2 rounded-xl bg-muted/60 p-3 sm:col-span-2">
            <div className="grid grid-cols-[minmax(0,1fr)_6rem] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
              <Field label={t('Amount')} error={errors.amount?.message}>
                <input
                  {...register('amount')}
                  className={cn(
                    inputClass,
                    'min-h-14 text-xl font-semibold tabular-nums sm:text-2xl',
                  )}
                  inputMode="decimal"
                  placeholder="0.00"
                  autoFocus
                />
              </Field>
              <Field label={t('Currency')} error={errors.currency?.message}>
                <select
                  {...register('currency', {
                    onChange: (event) => {
                      setValue(
                        'account_id',
                        defaultAccount(event.target.value),
                        { shouldValidate: true },
                      )
                      if (savingsMode) setValue('goal_id', '')
                    },
                  })}
                  className={cn(inputClass, 'min-h-14 font-semibold')}
                >
                  {currencies.map((code) => (
                    <option key={code}>{code}</option>
                  ))}
                </select>
              </Field>
            </div>
            <p className="text-xs text-muted-foreground">
              {t('Enter decimals without thousands separators.')}
            </p>
          </div>
          {savingsMode && (
            <div className="space-y-1.5">
              <Field
                label={t('Savings allocation')}
                error={errors.goal_id?.message}
              >
                <select {...register('goal_id')} className={inputClass}>
                  <SavingsGoalOptions
                    goals={savingsMode.goals}
                    currency={currency}
                  />
                </select>
              </Field>
              {selectedAccount && (
                <p className="text-xs text-muted-foreground">
                  {t('Current reserved savings')}{' '}
                  {money(
                    reservedAmount(
                      savingsMode.allocations,
                      selectedGoal || null,
                      selectedAccount,
                    ),
                    currency,
                  )}
                </p>
              )}
            </div>
          )}
          <div className="sm:col-span-2 space-y-1.5">
            <Field
              label={t('Exchange rate (NIO per USD)')}
              error={errors.exchange_rate?.message}
            >
              <input
                {...register('exchange_rate')}
                className={inputClass}
                inputMode="decimal"
                placeholder={t('Use default rate')}
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              {t(
                'Leave blank to keep the recorded rate or use your default rate for new transactions.',
              )}
            </p>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-28 flex-1">
                <Controller
                  control={control}
                  name="category_id"
                  render={({ field }) => (
                    <Field
                      label={t('Category')}
                      error={errors.category_id?.message}
                    >
                      <select {...field} className={inputClass}>
                        <option value="">{t('Select category')}</option>
                        {matching.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                />
              </div>
              <Button
                aria-label={t('Add category')}
                onClick={() => {
                  setCategoryCreated(false)
                  setAddingCategory(true)
                }}
              >
                <Plus size={17} aria-hidden="true" />
                <span className="sm:hidden">{t('Add')}</span>
                <span className="hidden sm:inline">{t('Add category')}</span>
              </Button>
            </div>
            {!matching.length && (
              <p className="text-xs text-muted-foreground">
                {t('Select or create a category to continue.')}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Field
              label={t('Financial account')}
              error={errors.account_id?.message}
            >
              <select {...register('account_id')} className={inputClass}>
                <AccountOptions accounts={accounts} currency={currency} />
              </select>
            </Field>
            <p className="text-xs text-muted-foreground">
              {t('An account is required for every transaction.')}
            </p>
            {matchingAccounts(currency).length === 0 && (
              <Link
                to="/finances/accounts"
                className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline"
              >
                {t('Create an account in this currency')}
              </Link>
            )}
          </div>
          <Field label={t('Date')} error={errors.transaction_date?.message}>
            <input
              type="date"
              {...register('transaction_date')}
              className={inputClass}
              aria-invalid={Boolean(errors.transaction_date)}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field
              label={t('Description (optional)')}
              error={errors.description?.message}
            >
              <textarea
                {...register('description')}
                className={inputClass}
                maxLength={500}
                rows={3}
              />
            </Field>
          </div>
        </fieldset>
        {save.isError && <ErrorNotice message={save.error.message} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose} disabled={save.isPending || addingCategory}>
            {t('Cancel')}
          </Button>
          <Button
            variant="primary"
            type="submit"
            disabled={save.isPending || addingCategory || !matching.length}
          >
            {save.isPending ? t('Saving...') : t('Save transaction')}
          </Button>
        </div>
      </form>
    </Card>
  )
}
