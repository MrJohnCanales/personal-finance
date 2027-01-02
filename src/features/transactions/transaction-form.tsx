import { formatExchangeRate } from '@/lib/exchange-rate'
import { useLocale } from '@/app/locale-context'
import { useUnsavedChanges } from '@/app/unsaved-changes-context'
import { useRecordUndo } from '@/app/use-record-undo'
import type {
  Account,
  SavingsAllocation,
  SavingsGoal,
} from '@/lib/database.types'
import { SavingsGoalOptions } from '@/features/finances/finance-ui'
import { reservedAmount } from '@/features/finances/finance-domain'
import { saveSavingsExpense } from '@/features/finances/finance-data'
import { z } from 'zod'
import { Link } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useId, useRef, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronDown, Plus, X } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Modal } from '@/components/ui/modal'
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
  template,
  initialKind = 'expense',
  initialAccount,
  initialCategory,
  savingsMode,
  onClose,
  onSaved,
}: {
  owner: string
  categories: Category[]
  accounts: Account[]
  transaction?: Transaction
  template?: Transaction
  initialKind?: TransactionValues['kind']
  initialAccount?: Account
  initialCategory?: Category
  savingsMode?: {
    goals: SavingsGoal[]
    allocations: SavingsAllocation[]
  }
  onClose: () => void
  onSaved: (values: TransactionValues, keepOpen: boolean) => void
}) {
  const { t, language, money } = useLocale()
  const titleId = useId()
  const queryClient = useQueryClient()
  const { register: registerUndo } = useRecordUndo(owner)
  const [addingCategory, setAddingCategory] = useState(false)
  const [categoryCreated, setCategoryCreated] = useState(false)
  const returnCategoryFocus = useRef(false)
  const [currencyChosen, setCurrencyChosen] = useState(
    Boolean(transaction || template),
  )
  const [accountChosen, setAccountChosen] = useState(
    Boolean(transaction || template || initialAccount),
  )
  const sameCurrencyRequired = Boolean(savingsMode || transaction?.from_savings)
  const source = transaction ?? template
  const defaultCurrency =
    source?.currency ??
    initialAccount?.currency ??
    (accounts.some((account) => account.currency === 'NIO') ? 'NIO' : 'USD')
  const matchingAccounts = (currency: Account['currency']) =>
    accounts.filter((account) => account.currency === currency)
  const defaultAccount = (currency: Account['currency']) => {
    const matches = matchingAccounts(currency)
    if (!sameCurrencyRequired && accounts.length === 1) return accounts[0].id
    return matches.length === 1 ? matches[0].id : ''
  }
  const {
    register,
    control,
    setValue,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isDirty },
  } = useForm<TransactionValues & { goal_id?: string }>({
    resolver: zodResolver(
      createTransactionSchema(language).extend({
        goal_id: z
          .union([z.literal(''), z.uuid('Select a savings goal.')])
          .optional(),
      }),
    ),
    defaultValues: {
      kind: savingsMode ? 'expense' : (source?.kind ?? initialKind),
      category_id:
        source?.category_id ??
        (initialCategory?.kind === initialKind ? initialCategory.id : ''),
      account_id: source
        ? (source.account_id ?? '')
        : (initialAccount?.id ?? defaultAccount(defaultCurrency)),
      amount: source ? decimalAmount(source.amount_minor) : '',
      currency: defaultCurrency,
      exchange_rate: transaction?.exchange_rate
        ? formatExchangeRate(transaction.exchange_rate)
        : '',
      description: source?.description ?? '',
      transaction_date: transaction?.transaction_date ?? localToday(),
      goal_id: transaction?.savings_goal_id ?? '',
    },
  })
  const { allowLeave, confirmDiscard } = useUnsavedChanges(isDirty)
  useEffect(() => {
    if (window.matchMedia('(min-width: 768px)').matches) setFocus('amount')
  }, [setFocus])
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
      values: { goal_id, ...values },
    }: {
      values: TransactionValues & { goal_id?: string }
      keepOpen: boolean
    }) =>
      savingsMode
        ? saveSavingsExpense(
            owner,
            { ...values, kind: 'expense', goal_id: goal_id ?? '' },
            transaction?.id,
            ...(transaction && registerUndo ? ([registerUndo] as const) : []),
          )
        : transaction && registerUndo
          ? saveTransaction(
              owner,
              values,
              transaction.id,
              undefined,
              registerUndo,
            )
          : saveTransaction(owner, values, transaction?.id),
    onSuccess: async (_id, { values, keepOpen }) => {
      await queryClient.invalidateQueries({ queryKey: transactionKey(owner) })
      if (keepOpen) {
        reset({
          ...values,
          amount: '',
          description: '',
          exchange_rate: '',
          transaction_date: localToday(),
        })
        setCategoryCreated(false)
      }
      allowLeave()
      onSaved(values, keepOpen)
    },
  })
  useEffect(() => {
    if (save.isSuccess && save.variables?.keepOpen) setFocus('amount')
  }, [save.isSuccess, save.variables, setFocus])
  const submit = (keepOpen: boolean) =>
    handleSubmit((values) => {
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
            (!sameCurrencyRequired || account.currency === values.currency),
        )
      ) {
        setError('account_id', {
          message: sameCurrencyRequired
            ? 'Select an account in the transaction currency.'
            : 'Select an account.',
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
      save.mutate({ values, keepOpen })
    })
  const requestClose = () => {
    if (!save.isPending && !addingCategory && confirmDiscard()) onClose()
  }
  return (
    <Modal
      aria-labelledby={titleId}
      onDismiss={requestClose}
      className="transaction-editor fixed inset-0 m-0 max-h-none w-full max-w-none overflow-hidden md:left-auto md:w-[min(100%,36rem)] md:border-l md:border-border md:shadow-2xl"
    >
      <Card className="relative flex h-full min-h-0 min-w-0 flex-col rounded-none border-0 p-0 shadow-none sm:p-0">
        <h2
          id={titleId}
          className="border-b border-border px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-4 pr-16 text-xl font-semibold sm:px-6 sm:pr-16"
        >
          {savingsMode
            ? t(transaction ? 'Edit savings expense' : 'Pay from savings')
            : transaction
              ? t('Edit transaction')
              : t('New transaction')}
        </h2>
        <Button
          aria-label={t('Close transaction')}
          className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-4 size-11 border-0 px-0"
          onClick={requestClose}
          disabled={save.isPending || addingCategory}
        >
          <X size={22} aria-hidden="true" />
        </Button>
        {addingCategory && (
          <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-x-none p-4 sm:p-6">
            <CategoryForm
              owner={owner}
              fixedKind={kind}
              onSaved={(id) => {
                setValue('category_id', id, {
                  shouldValidate: true,
                  shouldDirty: true,
                })
                setCategoryCreated(true)
              }}
              onClose={() => {
                returnCategoryFocus.current = true
                setAddingCategory(false)
              }}
            />
          </div>
        )}
        <form
          onSubmit={submit(false)}
          noValidate
          className={cn(
            'flex min-h-0 min-w-0 flex-1 flex-col',
            addingCategory && 'hidden',
          )}
        >
          <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain overscroll-x-none px-4 py-4 sm:px-6 sm:py-5">
            {(transaction?.from_savings || savingsMode) && (
              <p className="rounded-xl bg-primary/10 p-3 text-sm font-medium text-primary">
                {t('Paid from savings')}
              </p>
            )}
            {categoryCreated && !addingCategory && (
              <SuccessNotice message={t('Category created.')} />
            )}
            {save.isSuccess && save.variables?.keepOpen && (
              <SuccessNotice message={t('Transaction saved.')} />
            )}
            <fieldset
              disabled={save.isPending || addingCategory}
              className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2"
            >
              {!savingsMode && (
                <fieldset className="min-w-0 space-y-2 sm:col-span-2">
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
                            'flex min-h-12 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary',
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
                                  shouldDirty: true,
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
              <div className="min-w-0 space-y-2 rounded-xl bg-muted/60 p-3 sm:col-span-2">
                <div className="grid grid-cols-[minmax(0,1fr)_6rem] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
                  <Field label={t('Amount')} error={errors.amount?.message}>
                    <input
                      {...register('amount', {
                        onChange: () => {
                          setCurrencyChosen(true)
                        },
                      })}
                      className={cn(
                        inputClass,
                        'min-h-20 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl',
                      )}
                      inputMode="decimal"
                      placeholder="0.00"
                    />
                  </Field>
                  <Field label={t('Currency')} error={errors.currency?.message}>
                    <select
                      {...register('currency', {
                        onChange: (event) => {
                          setCurrencyChosen(true)
                          if (sameCurrencyRequired || !accountChosen)
                            setValue(
                              'account_id',
                              defaultAccount(event.target.value) ||
                                (sameCurrencyRequired ? '' : selectedAccount),
                              { shouldValidate: true, shouldDirty: true },
                            )
                          if (savingsMode)
                            setValue('goal_id', '', { shouldDirty: true })
                        },
                      })}
                      className={cn(inputClass, 'min-h-20 font-semibold')}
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
                <div className="min-w-0 space-y-1.5">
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
              <div className="min-w-0 space-y-1.5 sm:col-span-2">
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
                    className="max-[360px]:size-12 max-[360px]:px-0"
                    onClick={() => {
                      setCategoryCreated(false)
                      setAddingCategory(true)
                    }}
                  >
                    <Plus size={17} aria-hidden="true" />
                    <span className="hidden min-[361px]:inline sm:hidden">
                      {t('Add')}
                    </span>
                    <span className="hidden sm:inline">
                      {t('Add category')}
                    </span>
                  </Button>
                </div>
                {!matching.length && (
                  <p className="text-xs text-muted-foreground">
                    {t('Select or create a category to continue.')}
                  </p>
                )}
              </div>
              <div className="min-w-0 space-y-1.5">
                <Field
                  label={t('Financial account')}
                  error={errors.account_id?.message}
                >
                  <select
                    {...register('account_id', {
                      onChange: (event) => {
                        setAccountChosen(true)
                        const account = accounts.find(
                          (item) => item.id === event.target.value,
                        )
                        if (
                          account &&
                          account.currency !== currency &&
                          (sameCurrencyRequired || !currencyChosen)
                        ) {
                          setValue('currency', account.currency, {
                            shouldValidate: true,
                            shouldDirty: true,
                          })
                          if (savingsMode)
                            setValue('goal_id', '', { shouldDirty: true })
                        }
                      },
                    })}
                    className={inputClass}
                  >
                    <option value="">{t('Select an account.')}</option>
                    {accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name} ({account.currency})
                      </option>
                    ))}
                  </select>
                </Field>
                {!selectedAccount && (
                  <p className="text-xs text-muted-foreground">
                    {t('An account is required for every transaction.')}
                  </p>
                )}
                {sameCurrencyRequired &&
                  matchingAccounts(currency).length === 0 && (
                    <Link
                      to="/finances/accounts"
                      className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline"
                    >
                      {t('Create an account in this currency')}
                    </Link>
                  )}
                {!sameCurrencyRequired &&
                  accounts.some(
                    (account) =>
                      account.id === selectedAccount &&
                      account.currency !== currency,
                  ) && (
                    <p className="text-xs text-muted-foreground">
                      {t(
                        'This transaction will be converted to the account currency using its recorded exchange rate.',
                      )}
                    </p>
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
              <div className="min-w-0 sm:col-span-2">
                <Field
                  label={t('Description (optional)')}
                  error={errors.description?.message}
                >
                  <textarea
                    {...register('description')}
                    className={inputClass}
                    maxLength={500}
                    rows={2}
                  />
                </Field>
              </div>
              <details
                className="group min-w-0 rounded-xl border border-border sm:col-span-2"
                open={Boolean(
                  transaction?.exchange_rate ||
                  errors.exchange_rate ||
                  (!sameCurrencyRequired &&
                    accounts.some(
                      (account) =>
                        account.id === selectedAccount &&
                        account.currency !== currency,
                    )),
                )}
              >
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm font-medium hover:bg-muted [&::-webkit-details-marker]:hidden">
                  {t('Exchange rate (NIO per USD)')}
                  <ChevronDown
                    size={17}
                    className="shrink-0 text-muted-foreground group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="space-y-1.5 p-3 pt-0">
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
              </details>
            </fieldset>
            {save.isError && <ErrorNotice message={save.error.message} />}
          </div>
          <div className="grid min-w-0 shrink-0 grid-cols-2 gap-2 border-t border-border bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-4">
            <Button
              onClick={requestClose}
              className={
                !transaction && !savingsMode
                  ? 'min-h-12'
                  : 'col-span-2 min-h-12'
              }
              disabled={save.isPending || addingCategory}
            >
              {t('Cancel')}
            </Button>
            {!transaction && !savingsMode && (
              <Button
                onClick={submit(true)}
                disabled={save.isPending || addingCategory || !matching.length}
                className="min-h-12 px-2"
              >
                {t('Save and add another')}
              </Button>
            )}
            <Button
              variant="primary"
              type="submit"
              className="order-first col-span-2 min-h-12 text-base"
              disabled={save.isPending || addingCategory || !matching.length}
            >
              {save.isPending ? t('Saving...') : t('Save transaction')}
            </Button>
          </div>
        </form>
      </Card>
    </Modal>
  )
}
