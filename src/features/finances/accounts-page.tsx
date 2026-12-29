import { useQuery } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Link,
  useLocation,
  useOutletContext,
  useSearchParams,
} from 'react-router'
import { useEffect, useRef } from 'react'
import { Wallet, ArrowLeftRight, Plus, ArrowRight } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { ActionMenu } from '@/components/ui/action-menu'
import { Field, ErrorNotice } from '@/components/ui/form-controls'
import { inputClass } from '@/components/ui/form-controls'
import { useLocale } from '@/app/locale-context'
import type { Account, Transfer } from '@/lib/database.types'
import { decimalAmount } from '@/lib/money'
import { localToday } from '@/lib/financial-period'
import {
  transferSchema,
  accountLabels,
  type AccountValues,
  type TransferValues,
} from './finance-domain'
import {
  financeKey,
  balanceKey,
  listAccounts,
  listFinance,
  loadBalances,
  saveAccount,
  saveTransfer,
} from './finance-data'
import { AccountForm } from './account-form'
import { useFinanceEditor } from './finance-editor'
import {
  AccountOptions,
  CurrencyField,
  DeleteConfirmation,
  EmptyRecords,
  FormCard,
  LoadingRecords,
  RecordActions,
  RecordFeedback,
  SectionHeading,
} from './finance-ui'

function TransferForm({
  record,
  accounts,
  onSave,
  onCancel,
  pending,
  error,
}: {
  record?: Transfer
  accounts: Account[]
  onSave: (values: TransferValues) => void
  onCancel: () => void
  pending: boolean
  error?: string
}) {
  const { t, language } = useLocale()
  const initialCurrency =
    record?.currency ??
    (accounts.filter((account) => account.currency === 'NIO').length >= 2
      ? 'NIO'
      : 'USD')
  const {
    register,
    control,
    setValue,
    setError,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<TransferValues>({
    resolver: zodResolver(transferSchema(language)),
    defaultValues: {
      from_account_id: record?.from_account_id ?? '',
      to_account_id: record?.to_account_id ?? '',
      currency: initialCurrency,
      amount: record ? decimalAmount(record.amount_minor) : '',
      transfer_date: record?.transfer_date ?? localToday(),
      description: record?.description ?? '',
    },
  })
  const currency = useWatch({ control, name: 'currency' })
  const fromAccount = useWatch({ control, name: 'from_account_id' })
  const eligibleSources = accounts.filter((account) =>
    accounts.some(
      (other) => other.id !== account.id && other.currency === account.currency,
    ),
  )
  const submit = handleSubmit((values) => {
    if (
      !accounts.some(
        (account) =>
          account.id === values.from_account_id &&
          account.currency === values.currency,
      ) ||
      !accounts.some(
        (account) =>
          account.id === values.to_account_id &&
          account.currency === values.currency,
      )
    ) {
      setError('to_account_id', {
        message: 'Both accounts must use the selected currency.',
      })
      return
    }
    onSave(values)
  })
  return (
    <FormCard
      dirty={isDirty}
      title={record ? 'Edit transfer' : 'New transfer'}
      onSubmit={submit}
      onCancel={onCancel}
      pending={pending}
      error={error}
    >
      <CurrencyField>
        <select
          {...register('currency', {
            onChange: () => {
              setValue('from_account_id', '', { shouldDirty: true })
              setValue('to_account_id', '', { shouldDirty: true })
            },
          })}
          className={inputClass}
        >
          {(['NIO', 'USD'] as const)
            .filter((code) =>
              eligibleSources.some((account) => account.currency === code),
            )
            .map((code) => (
              <option key={code}>{code}</option>
            ))}
        </select>
      </CurrencyField>
      <Field label={t('From account')} error={errors.from_account_id?.message}>
        <select
          {...register('from_account_id', {
            onChange: (event) => {
              const source = accounts.find(
                (account) => account.id === event.target.value,
              )
              if (!source) return
              setValue('currency', source.currency, {
                shouldValidate: true,
                shouldDirty: true,
              })
              const destinations = accounts.filter(
                (account) =>
                  account.currency === source.currency &&
                  account.id !== source.id,
              )
              setValue(
                'to_account_id',
                destinations.length === 1 ? destinations[0].id : '',
                { shouldValidate: true, shouldDirty: true },
              )
            },
          })}
          className={inputClass}
        >
          <option value="">{t('Select an account.')}</option>
          {eligibleSources.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name} ({account.currency})
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('To account')} error={errors.to_account_id?.message}>
        <select {...register('to_account_id')} className={inputClass}>
          <AccountOptions
            accounts={accounts.filter((account) => account.id !== fromAccount)}
            currency={currency}
          />
        </select>
      </Field>
      <Field label={t('Amount')} error={errors.amount?.message}>
        <input
          {...register('amount')}
          className={inputClass}
          inputMode="decimal"
          placeholder="0.00"
        />
      </Field>
      <Field label={t('Date')} error={errors.transfer_date?.message}>
        <input
          {...register('transfer_date')}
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
    </FormCard>
  )
}

export function AccountsPage() {
  const state: unknown = useLocation().state
  const shortcut =
    state &&
    typeof state === 'object' &&
    'transferShortcut' in state &&
    typeof state.transferShortcut === 'string'
      ? state.transferShortcut
      : 'default'
  return <AccountsManager key={shortcut} />
}

function AccountsManager() {
  const owner = useOutletContext<string>()
  const location = useLocation()
  const { hash } = location
  const [params, setParams] = useSearchParams()
  const transferShortcut = params.get('operation') === 'transfer'
  const transfersSection = useRef<HTMLElement>(null)
  const { t, money, date } = useLocale()
  const today = localToday()
  const accounts = useQuery({
    queryKey: financeKey(owner, 'accounts'),
    queryFn: ({ signal }) => listAccounts(owner, signal),
  })
  useEffect(() => {
    if (hash === '#transfers' && !accounts.isPending) {
      if (!transferShortcut)
        transfersSection.current?.focus({ preventScroll: true })
      transfersSection.current?.scrollIntoView({ block: 'start' })
    }
  }, [hash, accounts.isPending, transferShortcut])
  const balances = useQuery({
    queryKey: balanceKey(owner, today),
    queryFn: ({ signal }) => loadBalances(owner, today, signal),
  })
  const transfers = useQuery({
    queryKey: financeKey(owner, 'transfers'),
    queryFn: ({ signal }) => listFinance(owner, 'transfers', signal),
  })
  const accountEditor = useFinanceEditor<Account, AccountValues>(
    owner,
    'accounts',
    (values, record, undo) =>
      saveAccount(
        owner,
        values,
        record?.id,
        ...(undo ? ([undo] as const) : []),
      ),
  )
  const transferEditor = useFinanceEditor<Transfer, TransferValues>(
    owner,
    'transfers',
    (values, record, undo) =>
      saveTransfer(
        owner,
        values,
        record?.id,
        ...(undo ? ([undo] as const) : []),
      ),
    transferShortcut ? 'new' : null,
  )
  const rows = [...(accounts.data ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name),
  )
  const canTransfer = ['NIO', 'USD'].some(
    (currency) =>
      rows.filter((account) => account.currency === currency).length >= 2,
  )
  const { editing: transferEditing, cancel: cancelTransfer } = transferEditor
  useEffect(() => {
    if (!transferShortcut || !accounts.isSuccess) return
    if (!canTransfer && transferEditing === 'new') {
      cancelTransfer()
      return
    }
    if (!transferEditing) {
      const next = new URLSearchParams(params)
      next.delete('operation')
      setParams(next, { replace: true, state: location.state })
    }
  }, [
    transferShortcut,
    accounts.isSuccess,
    canTransfer,
    transferEditing,
    cancelTransfer,
    params,
    setParams,
    location.state,
  ])
  const busy = !!(
    accountEditor.editing ||
    accountEditor.deleting ||
    transferEditor.editing ||
    transferEditor.deleting
  )
  const accountName = (id: string) =>
    rows.find((account) => account.id === id)?.name ?? t('Financial account')
  return (
    <div className="space-y-6">
      <SectionHeading
        title="Account balances"
        description="Total balances include available funds and reserved savings."
        action="New account"
        disabled={busy}
        onAdd={accountEditor.add}
      />
      <RecordFeedback message={accountEditor.feedback} />
      {accountEditor.editing && (
        <AccountForm
          key={
            accountEditor.editing === 'new' ? 'new' : accountEditor.editing.id
          }
          record={
            accountEditor.editing === 'new' ? undefined : accountEditor.editing
          }
          onSave={accountEditor.mutation.mutate}
          onCancel={accountEditor.cancel}
          pending={accountEditor.mutation.isPending}
          error={accountEditor.mutation.error?.message}
        />
      )}
      {accountEditor.deleting && (
        <DeleteConfirmation
          onCancel={accountEditor.cancel}
          onConfirm={accountEditor.confirmDelete}
          pending={accountEditor.removal.isPending}
          error={accountEditor.removal.error?.message}
        />
      )}
      {accounts.isPending ? (
        <LoadingRecords />
      ) : accounts.isError ? (
        <ErrorNotice
          message={accounts.error.message}
          retry={() => void accounts.refetch()}
        />
      ) : !rows.length ? (
        <EmptyRecords
          message="No accounts yet."
          description="Create an account to track where your money is held."
        />
      ) : (
        <>
          {balances.isError && (
            <ErrorNotice
              message={balances.error.message}
              retry={() => void balances.refetch()}
            />
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            {rows.map((account) => {
              const balance = balances.data?.find(
                (row) => row.id === account.id,
              )
              return (
                <Card key={account.id} className="min-w-0 space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                      <Wallet size={20} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold break-words">
                        {account.name}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {t(accountLabels[account.kind])} · {account.currency}
                      </p>
                    </div>
                    <ActionMenu
                      label={t('Actions for {name}', { name: account.name })}
                    >
                      <Link
                        to={`/transactions?new=1&account=${account.id}`}
                        aria-label={t('Record a transaction for {name}', {
                          name: account.name,
                        })}
                        className="flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-muted"
                      >
                        <Plus size={17} aria-hidden="true" />
                        {t('New transaction')}
                      </Link>
                      <Link
                        to={`/finances/savings?operation=contribution&account=${account.id}`}
                        className="flex min-h-11 items-center rounded-xl px-3 py-2 text-sm font-semibold hover:bg-muted"
                      >
                        {t('Save money')}
                      </Link>
                      <Link
                        to={`/finances/savings?operation=expense&account=${account.id}`}
                        className="flex min-h-11 items-center rounded-xl px-3 py-2 text-sm font-semibold hover:bg-muted"
                      >
                        {t('Pay from savings')}
                      </Link>
                      <div className="border-t border-border pt-1">
                        <RecordActions
                          inMenu
                          name={account.name}
                          disabled={busy}
                          onEdit={() => accountEditor.edit(account)}
                          onDelete={() => accountEditor.requestDelete(account)}
                        />
                      </div>
                    </ActionMenu>
                  </div>
                  <dl className="space-y-3 rounded-xl bg-muted/50 p-3 tabular-nums">
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        {t('Total balance')}
                      </dt>
                      <dd className="break-all text-2xl font-bold tracking-tight">
                        {balance
                          ? money(balance.balance, account.currency)
                          : '—'}
                      </dd>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">
                          {t('Available balance')}
                        </dt>
                        <dd className="break-all font-semibold">
                          {balance
                            ? money(balance.available, account.currency)
                            : '—'}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs text-muted-foreground">
                          {t('Reserved savings')}
                        </dt>
                        <dd className="break-all font-semibold">
                          {balance
                            ? money(balance.reserved, account.currency)
                            : '—'}
                        </dd>
                      </div>
                    </div>
                  </dl>
                  <p className="text-xs text-muted-foreground">
                    {t('Opening balance')}{' '}
                    {money(account.opening_balance_minor, account.currency)}
                  </p>
                  <div className="border-t border-border pt-1">
                    <Link
                      to={`/transactions?account=${account.id}`}
                      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                    >
                      {t('View transactions')}{' '}
                      <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  </div>
                </Card>
              )
            })}
          </div>
          <Card className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {t(
                'Existing unassigned transactions can be assigned from transaction history.',
              )}
            </p>
            <Link
              to="/transactions?account=unassigned"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline"
            >
              {t('Review unassigned transactions')}
            </Link>
          </Card>
        </>
      )}
      <section
        id="transfers"
        ref={transfersSection}
        tabIndex={-1}
        className="scroll-mt-24 space-y-4"
      >
        <SectionHeading
          title="Transfers"
          description="Transfers move money between your accounts in the same currency. They do not count as income or expenses."
        />
        <RecordFeedback message={transferEditor.feedback} />
        {accounts.isSuccess && !canTransfer && (
          <p className="text-sm text-muted-foreground">
            {t(
              'Create two accounts in the same currency to record a transfer.',
            )}
          </p>
        )}
        {transferEditor.editing &&
          (transferEditor.editing !== 'new' || canTransfer) && (
            <TransferForm
              key={
                transferEditor.editing === 'new'
                  ? 'new'
                  : transferEditor.editing.id
              }
              record={
                transferEditor.editing === 'new'
                  ? undefined
                  : transferEditor.editing
              }
              accounts={rows}
              onSave={transferEditor.mutation.mutate}
              onCancel={transferEditor.cancel}
              pending={transferEditor.mutation.isPending}
              error={transferEditor.mutation.error?.message}
            />
          )}
        {transferEditor.deleting && (
          <DeleteConfirmation
            onCancel={transferEditor.cancel}
            onConfirm={transferEditor.confirmDelete}
            pending={transferEditor.removal.isPending}
            error={transferEditor.removal.error?.message}
          />
        )}
        {transfers.isPending ? (
          <LoadingRecords />
        ) : transfers.isError ? (
          <ErrorNotice
            message={transfers.error.message}
            retry={() => void transfers.refetch()}
          />
        ) : !transfers.data.length ? (
          <EmptyRecords
            message="No transfers yet."
            description="Move money between two accounts in the same currency."
          />
        ) : (
          <Card>
            <ul className="divide-y divide-border">
              {[...transfers.data]
                .sort(
                  (a, b) =>
                    b.transfer_date.localeCompare(a.transfer_date) ||
                    a.id.localeCompare(b.id),
                )
                .map((transfer) => {
                  const name = t('From {source} to {destination}', {
                    source: accountName(transfer.from_account_id),
                    destination: accountName(transfer.to_account_id),
                  })
                  return (
                    <li
                      key={transfer.id}
                      className="grid items-center gap-3 py-4 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
                    >
                      <ArrowLeftRight
                        size={21}
                        className="text-primary"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="font-medium break-words">{name}</p>
                        <p className="text-xs text-muted-foreground break-words">
                          {date(transfer.transfer_date)} {transfer.description}
                        </p>
                        <p className="mt-1 break-all font-semibold">
                          {money(transfer.amount_minor, transfer.currency)}
                        </p>
                      </div>
                      <RecordActions
                        name={name}
                        disabled={busy}
                        onEdit={() => transferEditor.edit(transfer)}
                        onDelete={() => transferEditor.requestDelete(transfer)}
                      />
                    </li>
                  )
                })}
            </ul>
          </Card>
        )}
      </section>
    </div>
  )
}
