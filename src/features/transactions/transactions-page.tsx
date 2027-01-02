import { convertMinor } from '@/lib/exchange-rate'
import { useLocale } from '@/app/locale-context'
import { useRecordUndo } from '@/app/use-record-undo'
import { financeKey, listAccounts } from '@/features/finances/finance-data'
import { Fragment, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
  Tags,
  Pencil,
  Copy,
  Trash2,
  ReceiptText,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react'
import { useAuth } from '@/features/auth/auth-context'
import { Card } from '@/components/ui/card'
import { ActionMenu } from '@/components/ui/action-menu'
import { PageHeading } from '@/components/layout/page-heading'
import {
  Button,
  ErrorNotice,
  SuccessNotice,
} from '@/components/ui/form-controls'
import {
  categoryKey,
  transactionKey,
  listCategories,
  listTransactions,
  deleteTransaction,
} from './transaction-data'
import {
  defaultFilters,
  filtersFromSearch,
  filtersToSearch,
  pageSize,
  type Filters,
  type Transaction,
  type TransactionValues,
} from './transaction-domain'
import { TransactionForm } from './transaction-form'
import { TransactionFilters } from './transaction-filters'
import { LoadingSkeleton } from '@/components/ui/loading-skeleton'

type RecentEntries = Partial<
  Record<
    TransactionValues['kind'],
    Pick<TransactionValues, 'account_id' | 'category_id'>
  >
>

function TransactionManager({ owner }: { owner: string }) {
  const {
    t,
    money,
    date,
    kindLabel,
    count: transactionCount,
    number,
  } = useLocale()
  const queryClient = useQueryClient()
  const { scheduleDelete } = useRecordUndo(owner)
  const [searchParams, setSearchParams] = useSearchParams()
  const urlFilters = filtersFromSearch(searchParams)
  const urlFilterKey = JSON.stringify(urlFilters)
  const [descriptionSearch, setDescriptionSearch] = useState({
    key: urlFilterKey,
    value: '',
  })
  const filters = {
    ...urlFilters,
    search:
      descriptionSearch.key === urlFilterKey ? descriptionSearch.value : '',
  }
  const filterKey = JSON.stringify(filters)
  const [pagination, setPagination] = useState({ key: filterKey, page: 0 })
  const page = pagination.key === filterKey ? pagination.page : 0
  const setPage = (next: number | ((current: number) => number)) =>
    setPagination({
      key: filterKey,
      page: typeof next === 'function' ? next(page) : next,
    })
  const [editingTransaction, setEditing] = useState<Transaction | null>(null)
  const headingRef = useRef<HTMLDivElement>(null)
  const restoreNewFocus = useRef(false)
  const [template, setTemplate] = useState<Transaction | null>(null)
  const initialKind =
    searchParams.get('kind') === 'income' ? 'income' : 'expense'
  const recentKey = ['transaction-entry-selection', owner] as const
  const recentSelection =
    queryClient.getQueryData<RecentEntries>(recentKey)?.[initialKind]
  const editing = searchParams.get('new') === '1' ? 'new' : editingTransaction
  useEffect(() => {
    if (editing === null && restoreNewFocus.current) {
      restoreNewFocus.current = false
      if (document.activeElement === document.body) headingRef.current?.focus()
    }
  }, [editing])
  const [notice, setNotice] = useState<
    'Transaction saved.' | 'Transaction deleted.' | null
  >(null)
  const [deleting, setDeleting] = useState<Transaction | null>(null)
  const categories = useQuery({
    queryKey: categoryKey(owner),
    queryFn: ({ signal }) => listCategories(owner, signal),
  })
  const accounts = useQuery({
    queryKey: financeKey(owner, 'accounts'),
    queryFn: ({ signal }) => listAccounts(owner, signal),
  })
  const transactions = useQuery({
    queryKey: [...transactionKey(owner), filters, page],
    queryFn: ({ signal }) => listTransactions(owner, filters, page, signal),
  })
  const remove = useMutation({
    mutationFn: (id: string) => deleteTransaction(owner, id),
    onSuccess: async () => {
      setPage(0)
      await queryClient.invalidateQueries({ queryKey: transactionKey(owner) })
      setDeleting(null)
      setNotice('Transaction deleted.')
    },
  })
  const dialogVisible = Boolean(editing && categories.data && accounts.data)
  const busy = deleting !== null || (editing !== null && !dialogVisible)
  const count = transactions.data?.count ?? 0
  const rows = transactions.data?.rows ?? []
  const hasFilters = Object.keys(defaultFilters).some(
    (key) =>
      filters[key as keyof Filters] !== defaultFilters[key as keyof Filters],
  )
  const openNew = () => {
    setNotice(null)
    setTemplate(null)
    const next = new URLSearchParams(searchParams)
    next.set('new', '1')
    setSearchParams(next, { replace: true })
  }
  const closeEditor = () => {
    if (editing === 'new') restoreNewFocus.current = true
    setEditing(null)
    setTemplate(null)
    if (searchParams.has('new')) {
      const next = new URLSearchParams(searchParams)
      next.delete('new')
      next.delete('kind')
      setSearchParams(next, { replace: true })
    }
  }
  return (
    <div className="space-y-5">
      <div
        ref={headingRef}
        tabIndex={-1}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <PageHeading title={t('Transactions')} />
        {!busy && (
          <Link
            to="/transactions/categories"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 py-2 text-sm font-semibold text-primary hover:bg-muted"
          >
            <Tags size={18} aria-hidden="true" /> {t('Categories')}
          </Link>
        )}
      </div>
      {notice && <SuccessNotice message={t(notice)} />}
      {categories.isError && (
        <ErrorNotice
          message={categories.error.message}
          retry={() => void categories.refetch()}
        />
      )}
      {accounts.isError && (
        <ErrorNotice
          message={accounts.error.message}
          retry={() => void accounts.refetch()}
        />
      )}
      {categories.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('Loading categories...')}
        </p>
      )}
      {editing && categories.data && accounts.data && (
        <TransactionForm
          key={
            editing === 'new'
              ? `new-${template?.id ?? searchParams.get('kind') ?? ''}`
              : editing.id
          }
          owner={owner}
          categories={categories.data}
          accounts={accounts.data}
          transaction={editing === 'new' ? undefined : editing}
          template={editing === 'new' ? (template ?? undefined) : undefined}
          initialKind={initialKind}
          initialAccount={accounts.data.find(
            (account) =>
              account.id === (filters.account || recentSelection?.account_id),
          )}
          initialCategory={categories.data.find(
            (category) => category.id === recentSelection?.category_id,
          )}
          onClose={closeEditor}
          onSaved={(values, keepOpen) => {
            if (editing === 'new') {
              queryClient.setQueryData<RecentEntries>(recentKey, (current) => ({
                ...current,
                [values.kind]: {
                  account_id: values.account_id,
                  category_id: values.category_id,
                },
              }))
            }
            if (!keepOpen) closeEditor()
            setPage(0)
            setNotice('Transaction saved.')
          }}
        />
      )}
      {deleting && (
        <Card className="space-y-3 border-destructive/40">
          <h2 className="font-semibold">{t('Delete transaction?')}</h2>
          <p className="text-sm text-muted-foreground">
            {t('Delete the {amount} {kind} dated {date}?', {
              amount: money(deleting.amount_minor, deleting.currency),
              kind: kindLabel(deleting.kind),
              date: date(deleting.transaction_date),
            })}
          </p>
          {remove.isError && <ErrorNotice message={remove.error.message} />}
          <div className="flex flex-wrap gap-2">
            <Button
              autoFocus
              disabled={remove.isPending}
              onClick={() => setDeleting(null)}
            >
              {t('Cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={remove.isPending}
              onClick={() => {
                const scheduled = scheduleDelete('transactions', deleting, () =>
                  deleteTransaction(owner, deleting.id, deleting),
                )
                if (scheduled === undefined) remove.mutate(deleting.id)
                else if (scheduled) {
                  setDeleting(null)
                  setPage(0)
                }
              }}
            >
              {remove.isPending ? t('Deleting...') : t('Confirm delete')}
            </Button>
          </div>
        </Card>
      )}
      <TransactionFilters
        key={filterKey}
        categories={categories.data ?? []}
        accounts={accounts.data ?? []}
        initial={filters}
        onApply={(values) => {
          const nextParams = filtersToSearch(searchParams, values)
          setDescriptionSearch({
            key: JSON.stringify(filtersFromSearch(nextParams)),
            value: values.search,
          })
          setPage(0)
          setSearchParams(nextParams, {
            replace: true,
          })
        }}
      />
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{t('Transaction history')}</h2>
          {transactions.isSuccess && (
            <p role="status" className="text-sm text-muted-foreground">
              {transactionCount(count)}
            </p>
          )}
        </div>
        {transactions.isPending ? (
          <LoadingSkeleton label={t('Loading transactions...')} kind="list" />
        ) : transactions.isError ? (
          <ErrorNotice
            message={transactions.error.message}
            retry={() => void transactions.refetch()}
          />
        ) : rows.length ? (
          <ul className="divide-y divide-border">
            {rows.map((transaction, index) => {
              const Icon =
                transaction.kind === 'income' ? ArrowDownLeft : ArrowUpRight
              const category = categories.data?.find(
                (item) => item.id === transaction.category_id,
              )
              const account = accounts.data?.find(
                (item) => item.id === transaction.account_id,
              )
              const showDate =
                (filters.sort === 'newest' || filters.sort === 'oldest') &&
                rows[index - 1]?.transaction_date !==
                  transaction.transaction_date
              return (
                <Fragment key={transaction.id}>
                  {showDate && (
                    <li className="bg-muted/50 px-3 py-2 text-xs font-semibold text-muted-foreground">
                      {date(transaction.transaction_date)}
                    </li>
                  )}
                  <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 py-2.5 sm:gap-3">
                    <span
                      className={`grid size-9 place-items-center rounded-xl ${transaction.kind === 'income' ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive'}`}
                    >
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="break-words font-medium">
                        {transaction.description ||
                          category?.name ||
                          t('Transaction')}
                      </p>
                      <p className="break-words text-xs text-muted-foreground">
                        {transaction.description && (
                          <span>{category?.name ?? t('Category')} · </span>
                        )}
                        {filters.sort !== 'newest' &&
                          filters.sort !== 'oldest' && (
                            <span>{date(transaction.transaction_date)} · </span>
                          )}
                        <span className="sr-only">
                          {kindLabel(transaction.kind)} ·{' '}
                        </span>
                        <span>{account?.name ?? t('Unassigned')}</span>
                        {account &&
                          account.currency !== transaction.currency &&
                          transaction.exchange_rate && (
                            <span className="block">
                              {t('Account amount')}{' '}
                              {money(
                                convertMinor(
                                  transaction.amount_minor,
                                  transaction.currency,
                                  account.currency,
                                  transaction.exchange_rate,
                                ),
                                account.currency,
                              )}
                            </span>
                          )}
                        {transaction.from_savings && (
                          <span> · {t('Paid from savings')}</span>
                        )}
                      </p>
                    </div>
                    <div className="flex min-w-0 flex-col items-end gap-0 sm:flex-row sm:gap-2">
                      <p
                        className={`max-w-28 break-all text-right text-sm font-semibold tabular-nums sm:max-w-none sm:text-base ${transaction.kind === 'income' ? 'text-primary' : 'text-foreground'}`}
                      >
                        {transaction.kind === 'income' ? '+' : '−'}
                        {money(transaction.amount_minor, transaction.currency)}
                      </p>
                      <ActionMenu
                        label={t(
                          'Actions for transaction dated {date} for {amount}',
                          {
                            date: date(transaction.transaction_date),
                            amount: money(
                              transaction.amount_minor,
                              transaction.currency,
                            ),
                          },
                        )}
                      >
                        {!transaction.from_savings && (
                          <Button
                            className="w-full justify-start border-0 px-3"
                            aria-label={t('Duplicate transaction')}
                            disabled={
                              busy || !categories.data || !accounts.isSuccess
                            }
                            onClick={() => {
                              openNew()
                              setTemplate(transaction)
                            }}
                          >
                            <Copy size={16} aria-hidden="true" />
                            {t('Duplicate transaction')}
                          </Button>
                        )}
                        <Button
                          className="w-full justify-start border-0 px-3"
                          aria-label={t(
                            'Edit transaction dated {date} for {amount}',
                            {
                              date: date(transaction.transaction_date),
                              amount: money(
                                transaction.amount_minor,
                                transaction.currency,
                              ),
                            },
                          )}
                          disabled={
                            busy || !categories.data || !accounts.isSuccess
                          }
                          onClick={() => {
                            setNotice(null)
                            setEditing(transaction)
                          }}
                        >
                          <Pencil size={16} aria-hidden="true" />
                          {t('Edit')}
                        </Button>
                        <Button
                          className="w-full justify-start border-0 px-3"
                          variant="danger"
                          aria-label={t(
                            'Delete transaction dated {date} for {amount}',
                            {
                              date: date(transaction.transaction_date),
                              amount: money(
                                transaction.amount_minor,
                                transaction.currency,
                              ),
                            },
                          )}
                          disabled={busy}
                          onClick={() => {
                            remove.reset()
                            setNotice(null)
                            setDeleting(transaction)
                          }}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                          {t('Delete')}
                        </Button>
                      </ActionMenu>
                    </div>
                  </li>
                </Fragment>
              )
            })}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <ReceiptText
              size={32}
              className="text-muted-foreground"
              aria-hidden="true"
            />
            <h3 className="font-semibold">
              {hasFilters
                ? t('No matching transactions')
                : t('No transactions yet')}
            </h3>
            <p className="text-sm text-muted-foreground">
              {t(
                hasFilters
                  ? 'Try a different search or clear your filters.'
                  : 'Start recording your income and expenses.',
              )}
            </p>
            {!hasFilters &&
              !busy &&
              categories.isSuccess &&
              accounts.isSuccess && (
                <Button variant="primary" onClick={openNew}>
                  <Plus size={18} aria-hidden="true" />
                  {t('Record a transaction')}
                </Button>
              )}
          </div>
        )}
        {(page > 0 || count > pageSize) && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <Button disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              {t('Previous')}
            </Button>
            <span className="text-sm text-muted-foreground">
              {transactions.isSuccess
                ? t('Page {page} of {total}', {
                    page: number(page + 1),
                    total: number(Math.max(1, Math.ceil(count / pageSize))),
                  })
                : t('Page {page}', { page: number(page + 1) })}
            </span>
            <Button
              disabled={
                !transactions.isSuccess || (page + 1) * pageSize >= count
              }
              onClick={() => setPage((p) => p + 1)}
            >
              {t('Next')}
            </Button>
          </div>
        )}
      </Card>
    </div>
  )
}

export function TransactionsPage() {
  const { session } = useAuth()
  return session ? (
    <TransactionManager key={session.user.id} owner={session.user.id} />
  ) : null
}
