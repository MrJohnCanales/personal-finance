import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router'
import { useLocale } from '@/app/locale-context'
import { Field, inputClass } from '@/components/ui/form-controls'
import type {
  Account,
  SavingsAllocation,
  SavingsGoal,
  SavingsMovement,
} from '@/lib/database.types'
import { decimalAmount } from '@/lib/money'
import { localToday } from '@/lib/financial-period'
import {
  savingsMovementSchema,
  reservedAmount,
  type SavingsMovementValues,
} from './finance-domain'
import {
  AccountOptions,
  CurrencyField,
  CurrencyOptions,
  FormCard,
  SavingsGoalOptions,
} from './finance-ui'

export function SavingsMovementForm({
  record,
  kind,
  accounts,
  goals,
  allocations,
  balances,
  initialGoalId,
  initialAccountId,
  onSave,
  onCancel,
  pending,
  error,
}: {
  record?: SavingsMovement
  kind: SavingsMovementValues['kind']
  accounts: Account[]
  goals: SavingsGoal[]
  allocations: SavingsAllocation[]
  balances: { id: string; available: string }[]
  initialGoalId?: string
  initialAccountId?: string
  onSave: (values: SavingsMovementValues) => void
  onCancel: () => void
  pending: boolean
  error?: string
}) {
  const { t, money, language } = useLocale()
  const goal = goals.find((item) => item.id === initialGoalId)
  const initialAccount = accounts.find((item) => item.id === initialAccountId)
  const currency =
    record?.currency ??
    goal?.currency ??
    initialAccount?.currency ??
    accounts[0]?.currency ??
    'NIO'
  const matching = accounts.filter((account) => account.currency === currency)
  const initialSource =
    record?.from_account_id ??
    (initialAccount?.currency === currency
      ? initialAccount.id
      : matching.length === 1
        ? matching[0].id
        : '')
  const {
    register,
    control,
    setValue,
    setError,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<SavingsMovementValues>({
    resolver: zodResolver(savingsMovementSchema(language)),
    defaultValues: {
      kind: record?.kind ?? kind,
      from_account_id: initialSource,
      to_account_id: record?.to_account_id ?? initialSource,
      currency,
      goal_id: record?.goal_id ?? goal?.id ?? '',
      amount: record ? decimalAmount(record.amount_minor) : '',
      movement_date: record?.movement_date ?? localToday(),
      description: record?.description ?? '',
    },
  })
  const selectedCurrency = useWatch({ control, name: 'currency' })
  const selectedSource = useWatch({ control, name: 'from_account_id' })
  const selectedDestination = useWatch({ control, name: 'to_account_id' })
  const selectedGoal = useWatch({ control, name: 'goal_id' })
  const contribution = kind === 'contribution'
  const current = contribution
    ? balances.find((balance) => balance.id === selectedSource)?.available
    : reservedAmount(allocations, selectedGoal || null, selectedSource)
  return (
    <FormCard
      dirty={isDirty}
      title={
        record
          ? contribution
            ? 'Edit savings contribution'
            : 'Edit savings withdrawal'
          : contribution
            ? 'Save money'
            : 'Withdraw savings'
      }
      onSubmit={handleSubmit((values) => {
        for (const field of ['from_account_id', 'to_account_id'] as const) {
          if (
            !accounts.some(
              (account) =>
                account.id === values[field] &&
                account.currency === values.currency,
            )
          ) {
            setError(field, {
              message: 'Select an account in the transaction currency.',
            })
            return
          }
        }
        if (
          values.goal_id &&
          !goals.some(
            (goal) =>
              goal.id === values.goal_id && goal.currency === values.currency,
          )
        ) {
          setError('goal_id', {
            message: 'Select a savings goal in the transaction currency.',
          })
          return
        }
        onSave(values)
      })}
      onCancel={onCancel}
      pending={pending}
      error={error}
    >
      <CurrencyField>
        <select
          {...register('currency', {
            onChange: (event) => {
              const matches = accounts.filter(
                (account) => account.currency === event.target.value,
              )
              const id = matches.length === 1 ? matches[0].id : ''
              setValue('from_account_id', id, { shouldDirty: true })
              setValue('to_account_id', id, { shouldDirty: true })
              setValue('goal_id', '', { shouldDirty: true })
            },
          })}
          className={inputClass}
        >
          <CurrencyOptions />
        </select>
      </CurrencyField>
      <Field label={t('Amount')} error={errors.amount?.message}>
        <input
          {...register('amount')}
          inputMode="decimal"
          className={inputClass}
          placeholder="0.00"
        />
      </Field>
      <Field label={t('Savings allocation')} error={errors.goal_id?.message}>
        <select {...register('goal_id')} className={inputClass}>
          <SavingsGoalOptions goals={goals} currency={selectedCurrency} />
        </select>
      </Field>
      <Field label={t('Date')} error={errors.movement_date?.message}>
        <input
          type="date"
          {...register('movement_date')}
          className={inputClass}
        />
      </Field>
      <div className="space-y-1.5">
        <Field
          label={t(
            contribution ? 'Available funds account' : 'Savings account',
          )}
          error={errors.from_account_id?.message}
        >
          <select
            {...register('from_account_id', {
              onChange: (event) => {
                if (
                  !selectedDestination ||
                  selectedDestination === selectedSource
                )
                  setValue('to_account_id', event.target.value, {
                    shouldDirty: true,
                  })
              },
            })}
            className={inputClass}
          >
            <AccountOptions accounts={accounts} currency={selectedCurrency} />
          </select>
        </Field>
        {selectedSource && current !== undefined && (
          <p className="text-xs text-muted-foreground">
            {t(
              contribution
                ? 'Current available balance'
                : 'Current reserved savings',
            )}{' '}
            {money(current, selectedCurrency)}
          </p>
        )}
      </div>
      <Field
        label={t(contribution ? 'Savings account' : 'Available funds account')}
        error={errors.to_account_id?.message}
      >
        <select {...register('to_account_id')} className={inputClass}>
          <AccountOptions accounts={accounts} currency={selectedCurrency} />
        </select>
      </Field>
      <p className="text-xs text-muted-foreground sm:col-span-2">
        {t(
          'You can use the same account or move funds between accounts in the same currency.',
        )}
      </p>
      {!accounts.some((account) => account.currency === selectedCurrency) && (
        <Link
          to="/finances/accounts"
          className="text-sm font-semibold text-primary hover:underline sm:col-span-2"
        >
          {t('Create an account in this currency')}
        </Link>
      )}
      <div className="sm:col-span-2">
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
      </div>
    </FormCard>
  )
}
