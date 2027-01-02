import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import { AuthContext } from '@/features/auth/auth-context'
import { LocaleProvider } from '@/app/locale-provider'
import { UndoProvider } from '@/app/undo-provider'
import { TransactionsPage } from '@/features/transactions/transactions-page'
import { CategoriesPage } from '@/features/categories/categories-page'
import {
  type Category,
  type Transaction,
} from '@/features/transactions/transaction-domain'

const api = vi.hoisted(() => ({
  listCategories: vi.fn(),
  listTransactions: vi.fn(),
  saveCategory: vi.fn(),
  deleteCategory: vi.fn(),
  saveTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
}))

vi.mock('@/features/transactions/transaction-data', () => ({
  ...api,
  categoryKey: (owner: string) => ['categories', owner],
  transactionKey: (owner: string) => ['transactions', owner],
}))

vi.mock('@/features/finances/finance-data', () => ({
  financeKey: (owner: string, table: string) => [
    'transactions',
    owner,
    'finance',
    table,
  ],
  listAccounts: async () => [
    {
      id: '52e2aa3a-9927-46ff-9601-123f96b5c79c',
      currency: 'NIO',
      name: 'Cash',
      kind: 'cash',
      opening_balance_minor: 0,
      user_id: 'owner-a',
    },
    {
      id: '502acfa5-0fbc-43b9-938d-27bca9a3416e',
      currency: 'USD',
      name: 'Dollar account',
      kind: 'bank',
      opening_balance_minor: 0,
      user_id: 'owner-a',
    },
  ],
}))

const owner = 'owner-a'
const expense: Category = {
  id: 'b2d7c6c8-b5bd-4c18-ac5b-3d696ad411ab',
  user_id: owner,
  name: 'Groceries',
  kind: 'expense',
}
const income: Category = {
  id: '502acfa5-0fbc-43b9-938d-27bca9a3416e',
  user_id: owner,
  name: 'Salary',
  kind: 'income',
}
const transaction: Transaction = {
  id: '529b11e8-17ec-4446-89e7-5f302d8390fd',
  user_id: owner,
  category_id: expense.id,
  kind: 'expense',
  amount_minor: 1250,
  currency: 'NIO',
  description: 'Market',
  transaction_date: '2026-12-01',
  created_at: '2026-12-01T00:00:00Z',
  account_id: null,
  recurring_id: null,
  recurring_due_date: null,
  exchange_rate: null,
  from_savings: false,
  savings_goal_id: null,
}

function show(page: React.ReactNode, entry = '/') {
  const session: Session = {
    access_token: 'test',
    refresh_token: 'test',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: owner,
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: '2026-01-01',
    },
  }
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <AuthContext.Provider
          value={{ session, configured: true, loading: false }}
        >
          <LocaleProvider>{page}</LocaleProvider>
        </AuthContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  api.listCategories.mockResolvedValue([expense, income])
  api.listTransactions.mockResolvedValue({ rows: [transaction], count: 21 })
  api.saveCategory.mockResolvedValue(undefined)
  api.deleteCategory.mockResolvedValue(undefined)
  api.saveTransaction.mockResolvedValue(undefined)
  api.deleteTransaction.mockResolvedValue(undefined)
})

describe('Transaction management', () => {
  it('offers undo after confirming deletion and only deletes when requested', async () => {
    const user = userEvent.setup()
    show(
      <UndoProvider>
        <TransactionsPage />
      </UndoProvider>,
    )
    await screen.findByText('Market')
    const requestDelete = async () => {
      await user.click(screen.getByLabelText(/Actions for transaction dated/))
      await user.click(
        screen.getByRole('button', { name: /Delete transaction dated/ }),
      )
      await user.click(screen.getByRole('button', { name: 'Confirm delete' }))
    }
    await requestDelete()
    expect(api.deleteTransaction).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(api.deleteTransaction).not.toHaveBeenCalled()
    await requestDelete()
    await user.click(screen.getByRole('button', { name: 'Delete now' }))
    await waitFor(() =>
      expect(api.deleteTransaction).toHaveBeenCalledWith(
        owner,
        transaction.id,
        transaction,
      ),
    )
  })
  it('opens a report category drill-down with inclusive dates and both source currencies', async () => {
    show(
      <TransactionsPage />,
      `/transactions?from=2026-12-01&to=2026-12-20&filterKind=expense&category=${expense.id}`,
    )
    await screen.findByText('Market')
    expect(api.listTransactions).toHaveBeenCalledWith(
      owner,
      expect.objectContaining({
        from: '2026-12-01',
        to: '2026-12-20',
        kind: 'expense',
        category: expense.id,
        currency: '',
      }),
      0,
      expect.any(AbortSignal),
    )
  })
  it('opens account-specific history from an account link', async () => {
    const id = '52e2aa3a-9927-46ff-9601-123f96b5c79c'
    show(<TransactionsPage />, `/transactions?account=${id}`)
    await screen.findByText('Market')
    await waitFor(() =>
      expect(api.listTransactions).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({ account: id }),
        0,
        expect.any(AbortSignal),
      ),
    )
    expect(screen.getByLabelText('Account filter')).toHaveValue(id)
  })
  it('accepts a Spanish decimal amount and preserves user-entered text', async () => {
    localStorage.setItem('personal-finance-language', 'es')
    const user = userEvent.setup()
    show(<TransactionsPage />, '/transactions?new=1')
    const form = (
      await screen.findByRole('heading', {
        name: 'Nueva transacción',
      })
    ).parentElement!
    const fields = within(form)
    await user.selectOptions(fields.getByLabelText('Categoría'), expense.id)
    await user.type(fields.getByLabelText('Monto'), '13,25')
    await user.type(
      fields.getByLabelText('Descripción (opcional)'),
      'Mercado local',
    )
    await user.click(
      fields.getByRole('button', { name: 'Guardar transacción' }),
    )
    await waitFor(() =>
      expect(api.saveTransaction).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({
          amount: '13.25',
          description: 'Mercado local',
          category_id: expense.id,
        }),
        undefined,
      ),
    )
  })
  it('opens the transaction form from the dashboard shortcut', async () => {
    const user = userEvent.setup()
    show(<TransactionsPage />, '/transactions?new=1')
    expect(
      await screen.findByRole('heading', { name: 'New transaction' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(
      screen.queryByRole('heading', { name: 'New transaction' }),
    ).not.toBeInTheDocument()
  })
  it('selects currency from the account and keeps the form open for another transaction', async () => {
    const user = userEvent.setup()
    show(<TransactionsPage />, '/transactions?new=1')
    const heading = await screen.findByRole('heading', {
      name: 'New transaction',
    })
    const fields = within(heading.parentElement!)
    await user.selectOptions(
      fields.getByLabelText('Financial account'),
      '502acfa5-0fbc-43b9-938d-27bca9a3416e',
    )
    expect(fields.getByLabelText('Currency')).toHaveValue('USD')
    await user.selectOptions(fields.getByLabelText('Category'), expense.id)
    await user.type(fields.getByLabelText('Amount'), '12.50')
    await user.click(
      fields.getByRole('button', { name: 'Save and add another' }),
    )
    await waitFor(() => expect(fields.getByLabelText('Amount')).toHaveValue(''))
    expect(fields.getByLabelText('Category')).toHaveValue(expense.id)
    expect(fields.getByLabelText('Currency')).toHaveValue('USD')
    await user.type(fields.getByLabelText('Amount'), '5.25')
    await user.click(fields.getByRole('button', { name: 'Save transaction' }))
    await waitFor(() => expect(api.saveTransaction).toHaveBeenCalledTimes(2))
    expect(api.saveTransaction).toHaveBeenLastCalledWith(
      owner,
      expect.objectContaining({ amount: '5.25', currency: 'USD' }),
      undefined,
    )
  })

  it.each([
    ['USD', 'NIO', '502acfa5-0fbc-43b9-938d-27bca9a3416e'],
    ['NIO', 'USD', '52e2aa3a-9927-46ff-9601-123f96b5c79c'],
  ])(
    'keeps a %s account selected for a %s transaction',
    async (accountCurrency, currency, accountId) => {
      const user = userEvent.setup()
      show(<TransactionsPage />, '/transactions?new=1')
      const fields = within(
        await screen.findByRole('dialog', { name: 'New transaction' }),
      )
      await user.selectOptions(
        fields.getByLabelText('Financial account'),
        accountId,
      )
      expect(fields.getByLabelText('Currency')).toHaveValue(accountCurrency)
      await user.selectOptions(fields.getByLabelText('Currency'), currency)
      expect(fields.getByLabelText('Financial account')).toHaveValue(accountId)
      await user.selectOptions(fields.getByLabelText('Category'), expense.id)
      await user.type(fields.getByLabelText('Amount'), '36.50')
      await user.type(
        fields.getByLabelText('Exchange rate (NIO per USD)'),
        '36.50',
      )
      await user.click(fields.getByRole('button', { name: 'Save transaction' }))
      await waitFor(() =>
        expect(api.saveTransaction).toHaveBeenCalledWith(
          owner,
          expect.objectContaining({
            currency,
            account_id: accountId,
            amount: '36.50',
            exchange_rate: '36.50',
          }),
          undefined,
        ),
      )
    },
  )

  it('shows the original amount and converted account amount and opens edit after touch-style blur', async () => {
    api.listTransactions.mockResolvedValue({
      rows: [
        {
          ...transaction,
          amount_minor: 3650,
          account_id: '502acfa5-0fbc-43b9-938d-27bca9a3416e',
          exchange_rate: 365000,
        },
      ],
      count: 1,
    })
    const user = userEvent.setup()
    show(<TransactionsPage />)
    await screen.findByText('Account amount USD 1.00')
    expect(screen.getByText(/NIO 36.50/)).toBeInTheDocument()
    const menu = screen.getByLabelText(/Actions for transaction dated/)
    await user.click(menu)
    fireEvent.blur(menu, { relatedTarget: null })
    fireEvent.blur(menu, { relatedTarget: document.body })
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    await user.click(
      screen.getByRole('button', { name: /Edit transaction dated/ }),
    )
    const editor = await screen.findByRole('dialog', {
      name: 'Edit transaction',
    })
    expect(within(editor).getByLabelText('Currency')).toHaveValue('NIO')
    expect(within(editor).getByLabelText('Amount')).toHaveValue('36.50')
  })

  it('prefills the most recently used account and category after navigating away and back', async () => {
    const user = userEvent.setup()
    const accountId = '502acfa5-0fbc-43b9-938d-27bca9a3416e'
    show(
      <>
        <Link to="/">Dashboard</Link>
        <Routes>
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route
            path="/"
            element={
              <Link to="/transactions?new=1&kind=expense">New expense</Link>
            }
          />
        </Routes>
      </>,
      '/transactions?new=1',
    )
    const editor = await screen.findByRole('dialog', {
      name: 'New transaction',
    })
    await user.selectOptions(
      within(editor).getByLabelText('Financial account'),
      accountId,
    )
    await user.selectOptions(
      within(editor).getByLabelText('Category'),
      expense.id,
    )
    await user.type(within(editor).getByLabelText('Amount'), '12.50')
    await user.click(
      within(editor).getByRole('button', { name: 'Save transaction' }),
    )
    await waitFor(() => expect(editor).not.toBeInTheDocument())
    await user.click(screen.getByRole('link', { name: 'Dashboard' }))
    await user.click(screen.getByRole('link', { name: 'New expense' }))
    const nextEditor = await screen.findByRole('dialog', {
      name: 'New transaction',
    })
    expect(within(nextEditor).getByLabelText('Financial account')).toHaveValue(
      accountId,
    )
    expect(within(nextEditor).getByLabelText('Category')).toHaveValue(
      expense.id,
    )
    expect(within(nextEditor).getByLabelText('Amount')).toHaveValue('')
  })

  it('duplicates an ordinary transaction as a new record', async () => {
    const user = userEvent.setup()
    show(<TransactionsPage />)
    await screen.findByText('Market')
    await user.click(screen.getByLabelText(/Actions for transaction dated/))
    await user.click(
      screen.getByRole('button', { name: 'Duplicate transaction' }),
    )
    const heading = await screen.findByRole('heading', {
      name: 'New transaction',
    })
    const fields = within(heading.parentElement!)
    expect(fields.getByLabelText('Amount')).toHaveValue('12.50')
    expect(fields.getByLabelText('Description (optional)')).toHaveValue(
      'Market',
    )
    await user.selectOptions(
      fields.getByLabelText('Financial account'),
      '52e2aa3a-9927-46ff-9601-123f96b5c79c',
    )
    await user.click(fields.getByRole('button', { name: 'Save transaction' }))
    await waitFor(() =>
      expect(api.saveTransaction).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({ amount: '12.50', description: 'Market' }),
        undefined,
      ),
    )
  })
  it('creates a transaction with a matching category and exact decimal input', async () => {
    const user = userEvent.setup()
    show(<TransactionsPage />, '/transactions?new=1')
    const form = (
      await screen.findByRole('heading', {
        name: 'New transaction',
      })
    ).parentElement!
    const fields = within(form)
    await user.selectOptions(fields.getByLabelText('Category'), expense.id)
    await user.click(fields.getByRole('radio', { name: 'Income' }))
    expect(fields.getByLabelText('Category')).toHaveValue('')
    expect(
      fields.queryByRole('option', { name: 'Groceries' }),
    ).not.toBeInTheDocument()
    await user.selectOptions(fields.getByLabelText('Category'), income.id)
    await user.type(fields.getByLabelText('Amount'), '18.25')
    await user.selectOptions(fields.getByLabelText('Currency'), 'USD')
    await user.click(fields.getByRole('button', { name: 'Save transaction' }))
    await waitFor(() =>
      expect(api.saveTransaction).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({
          kind: 'income',
          category_id: income.id,
          currency: 'USD',
          account_id: '502acfa5-0fbc-43b9-938d-27bca9a3416e',
          amount: '18.25',
        }),
        undefined,
      ),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'New transaction' }),
      ).not.toBeInTheDocument(),
    )
  })
  it('allows an exchange-rate override from the compact transaction form', async () => {
    const user = userEvent.setup()
    show(<TransactionsPage />, '/transactions?new=1')
    const form = (
      await screen.findByRole('heading', { name: 'New transaction' })
    ).parentElement!
    const fields = within(form)
    const disclosure = fields.getByText('Exchange rate (NIO per USD)', {
      selector: 'summary',
    })
    expect(disclosure.parentElement).not.toHaveAttribute('open')
    await user.click(disclosure)
    await user.type(
      fields.getByLabelText('Exchange rate (NIO per USD)'),
      '36.50',
    )
    await user.selectOptions(fields.getByLabelText('Category'), expense.id)
    await user.type(fields.getByLabelText('Amount'), '12.25')
    await user.click(fields.getByRole('button', { name: 'Save transaction' }))
    await waitFor(() =>
      expect(api.saveTransaction).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({ exchange_rate: '36.50', amount: '12.25' }),
        undefined,
      ),
    )
  })

  it('edits a transaction and confirms deletion', async () => {
    const user = userEvent.setup()
    show(<TransactionsPage />)
    await screen.findByText('Market')
    await user.click(screen.getByLabelText(/Actions for transaction dated/))
    await user.click(
      screen.getByRole('button', { name: /Edit transaction dated/ }),
    )
    const amount = screen.getByLabelText('Amount')
    expect(amount).toHaveValue('12.50')
    await user.clear(amount)
    await user.type(amount, '13.01')
    await user.click(screen.getByRole('button', { name: 'Save transaction' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Select an account.',
    )
    expect(api.saveTransaction).not.toHaveBeenCalled()
    await user.selectOptions(
      screen.getByLabelText('Financial account'),
      '52e2aa3a-9927-46ff-9601-123f96b5c79c',
    )
    await user.click(screen.getByRole('button', { name: 'Save transaction' }))
    await waitFor(() =>
      expect(api.saveTransaction).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({
          amount: '13.01',
          account_id: '52e2aa3a-9927-46ff-9601-123f96b5c79c',
        }),
        transaction.id,
      ),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Edit transaction' }),
      ).not.toBeInTheDocument(),
    )
    await user.click(screen.getByLabelText(/Actions for transaction dated/))
    await user.click(
      screen.getByRole('button', { name: /Delete transaction dated/ }),
    )
    expect(api.deleteTransaction).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Confirm delete' }))
    await waitFor(() =>
      expect(api.deleteTransaction).toHaveBeenCalledWith(owner, transaction.id),
    )
  })

  it('applies filters and navigates pages', async () => {
    const user = userEvent.setup()
    show(<TransactionsPage />)
    await screen.findByText('Market')
    await user.type(screen.getByLabelText('Search description'), 'market')
    await user.click(screen.getByRole('button', { name: 'More filters' }))
    await user.selectOptions(screen.getByLabelText('Currency'), 'NIO')
    await user.selectOptions(screen.getByLabelText('Sort by'), 'highest')
    await user.click(screen.getByRole('button', { name: 'Apply filters' }))
    await waitFor(() =>
      expect(api.listTransactions).toHaveBeenLastCalledWith(
        owner,
        expect.objectContaining({
          search: 'market',
          currency: 'NIO',
          sort: 'highest',
        }),
        0,
        expect.any(AbortSignal),
      ),
    )
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await waitFor(() =>
      expect(api.listTransactions).toHaveBeenLastCalledWith(
        owner,
        expect.objectContaining({ search: 'market' }),
        1,
        expect.any(AbortSignal),
      ),
    )
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() =>
      expect(api.listTransactions).toHaveBeenLastCalledWith(
        owner,
        expect.objectContaining({ search: '', currency: '', sort: 'newest' }),
        0,
        expect.any(AbortSignal),
      ),
    )
  })

  it('creates the first category without losing the transaction draft', async () => {
    const user = userEvent.setup()
    api.listCategories.mockResolvedValueOnce([]).mockResolvedValue([expense])
    api.listTransactions.mockResolvedValue({ rows: [], count: 0 })
    api.saveCategory.mockResolvedValue(expense.id)
    show(<TransactionsPage />)
    const newTransaction = await screen.findByRole('button', {
      name: 'Record a transaction',
    })
    await waitFor(() => expect(newTransaction).toBeEnabled())
    await user.click(newTransaction)
    await user.type(screen.getByLabelText('Amount'), '25.50')
    await user.click(screen.getByRole('button', { name: 'Add category' }))
    await user.type(screen.getByLabelText('Category name'), expense.name)
    await user.click(screen.getByRole('button', { name: 'Save category' }))
    await waitFor(() =>
      expect(screen.getByLabelText('Category')).toHaveValue(expense.id),
    )
    expect(screen.getByLabelText('Amount')).toHaveValue('25.50')
    expect(api.saveCategory).toHaveBeenCalledWith(
      owner,
      { name: expense.name, kind: 'expense' },
      undefined,
    )
    await user.click(screen.getByRole('button', { name: 'Save transaction' }))
    await waitFor(() =>
      expect(api.saveTransaction).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({ category_id: expense.id, amount: '25.50' }),
        undefined,
      ),
    )
    expect(await screen.findByText('Transaction saved.')).toBeInTheDocument()
  })

  it('prefills the selected account and income type from a quick entry link', async () => {
    const accountId = '52e2aa3a-9927-46ff-9601-123f96b5c79c'
    show(
      <TransactionsPage />,
      `/transactions?account=${accountId}&new=1&kind=income`,
    )
    expect(
      await screen.findByRole('heading', { name: 'New transaction' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Income' })).toBeChecked()
    expect(screen.getByLabelText('Financial account')).toHaveValue(accountId)
  })
})

describe('Category management', () => {
  it('creates and renames a category and displays a restricted-deletion error', async () => {
    const user = userEvent.setup()
    show(<CategoriesPage />)
    await screen.findByText('Groceries')
    await user.click(screen.getByRole('button', { name: 'New category' }))
    await user.type(screen.getByLabelText('Category name'), 'Transport')
    await user.click(screen.getByRole('button', { name: 'Save category' }))
    await waitFor(() =>
      expect(api.saveCategory).toHaveBeenCalledWith(
        owner,
        { name: 'Transport', kind: 'expense' },
        undefined,
      ),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'New category' }),
      ).not.toBeInTheDocument(),
    )
    await user.click(screen.getByRole('button', { name: 'Edit Groceries' }))
    await user.clear(screen.getByLabelText('Category name'))
    await user.type(screen.getByLabelText('Category name'), 'Food')
    await user.click(screen.getByRole('button', { name: 'Save category' }))
    await waitFor(() =>
      expect(api.saveCategory).toHaveBeenCalledWith(
        owner,
        { name: 'Food', kind: 'expense' },
        expense.id,
      ),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Edit category' }),
      ).not.toBeInTheDocument(),
    )
    api.deleteCategory.mockRejectedValueOnce(
      new Error('This category is in use.'),
    )
    await user.click(screen.getByRole('button', { name: 'Delete Groceries' }))
    await user.click(screen.getByRole('button', { name: 'Confirm delete' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This category is in use.',
    )
    expect(screen.getByText('Groceries')).toBeInTheDocument()
  })
})
