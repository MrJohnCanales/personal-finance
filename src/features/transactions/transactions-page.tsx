import { useLocale } from '@/app/locale-context'
import { financeKey, listAccounts } from '@/features/finances/finance-data'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
  Tags,
  Pencil,
  Trash2,
  ReceiptText,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react'
import { useAuth } from '@/features/auth/auth-context'
import { Card } from '@/components/ui/card'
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
  filterSchema,
  pageSize,
  type Filters,
  type Transaction,
} from './transaction-domain'
import { TransactionForm } from './transaction-form'
import { TransactionFilters } from './transaction-filters'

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
  const [searchParams, setSearchParams] = useSearchParams()
  const [filters, setFilters] = useState<Filters>(() => {
    const account = filterSchema.shape.account.safeParse(
      searchParams.get('account') ?? '',
    )
    return { ...defaultFilters, account: account.success ? account.data : '' }
  })
  const [page, setPage] = useState(0)
  const [editingTransaction, setEditing] = useState<Transaction | null>(null)
  const editing = searchParams.get('new') === '1' ? 'new' : editingTransaction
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
  const busy = editing !== null || deleting !== null
  const count = transactions.data?.count ?? 0
  const rows = transactions.data?.rows ?? []
  const hasFilters = Object.keys(defaultFilters).some(
    (key) =>
      filters[key as keyof Filters] !== defaultFilters[key as keyof Filters],
  )
  const openNew = () => {
    setNotice(null)
    const next = new URLSearchParams(searchParams)
    next.set('new', '1')
    setSearchParams(next, { replace: true })
  }
  const closeEditor = () => {
    setEditing(null)
    if (searchParams.has('new')) {
      const next = new URLSearchParams(searchParams)
      next.delete('new')
      next.delete('kind')
      setSearchParams(next, { replace: true })
    }
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeading
          title={t('Transactions')}
          description={t('Track income and expenses in NIO and USD.')}
        />
        {!busy && (
          <div className="flex flex-wrap gap-2">
            <Link
              to="/finances/savings?operation=contribution"
              className="inline-flex min-h-11 items-center rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold hover:bg-muted"
            >
              {t('Save money')}
            </Link>
            <Link
              to="/transactions/categories"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold hover:bg-muted"
            >
              <Tags size={18} aria-hidden="true" /> {t('Categories')}
            </Link>
            <Button
              variant="primary"
              disabled={!categories.isSuccess || !accounts.isSuccess}
              onClick={openNew}
            >
              <Plus size={18} aria-hidden="true" /> {t('New transaction')}
            </Button>
          </div>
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
              ? `new-${searchParams.get('kind') ?? ''}`
              : editing.id
          }
          owner={owner}
          categories={categories.data}
          accounts={accounts.data}
          transaction={editing === 'new' ? undefined : editing}
          initialKind={
            searchParams.get('kind') === 'income' ? 'income' : 'expense'
          }
          initialAccount={accounts.data.find(
            (account) => account.id === filters.account,
          )}
          onClose={closeEditor}
          onSaved={() => {
            closeEditor()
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
              onClick={() => remove.mutate(deleting.id)}
            >
              {remove.isPending ? t('Deleting...') : t('Confirm delete')}
            </Button>
          </div>
        </Card>
      )}
      <TransactionFilters
        categories={categories.data ?? []}
        accounts={accounts.data ?? []}
        initial={filters}
        onApply={(values) => {
          setFilters(values)
          setPage(0)
          const next = new URLSearchParams(searchParams)
          if (values.account) next.set('account', values.account)
          else next.delete('account')
          setSearchParams(next, { replace: true })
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
          <p
            role="status"
            className="py-8 text-center text-sm text-muted-foreground"
          >
            {t('Loading transactions...')}
          </p>
        ) : transactions.isError ? (
          <ErrorNotice
            message={transactions.error.message}
            retry={() => void transactions.refetch()}
          />
        ) : rows.length ? (
          <ul className="divide-y divide-border">
            {rows.map((transaction) => {
              const Icon =
                transaction.kind === 'income' ? ArrowDownLeft : ArrowUpRight
              const category = categories.data?.find(
                (item) => item.id === transaction.category_id,
              )
              const account = accounts.data?.find(
                (item) => item.id === transaction.account_id,
              )
              return (
                <li
                  key={transaction.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,auto)] items-center gap-x-3 gap-y-2 py-3 lg:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
                >
                  <span
                    className={`grid size-10 place-items-center rounded-xl ${transaction.kind === 'income' ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive'}`}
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
                      {category?.name ?? t('Category')} ·{' '}
                      {date(transaction.transaction_date)} ·{' '}
                      <span>{kindLabel(transaction.kind)}</span>
                      <span> · {account?.name ?? t('Unassigned')}</span>
                      {transaction.from_savings && (
                        <span> · {t('Paid from savings')}</span>
                      )}
                    </p>
                  </div>
                  <p
                    className={`max-w-32 break-all text-right text-sm font-semibold tabular-nums sm:max-w-none sm:text-base ${transaction.kind === 'income' ? 'text-primary' : 'text-foreground'}`}
                  >
                    {transaction.kind === 'income' ? '+' : '−'}
                    {money(transaction.amount_minor, transaction.currency)}
                  </p>
                  <div className="col-span-2 col-start-2 flex justify-end gap-1 lg:col-span-1 lg:col-start-auto">
                    <Button
                      className="size-11 px-0"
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
                      disabled={busy || !categories.data || !accounts.isSuccess}
                      onClick={() => {
                        setNotice(null)
                        setEditing(transaction)
                      }}
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </Button>
                    <Button
                      className="size-11 px-0"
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
                    </Button>
                  </div>
                </li>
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
