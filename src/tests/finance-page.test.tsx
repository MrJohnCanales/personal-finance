import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Link, MemoryRouter, Routes, Route, Outlet } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LocaleProvider } from '@/app/locale-provider'
import { AccountsPage } from '@/features/finances/accounts-page'
import { BudgetsPage } from '@/features/finances/budgets-page'
import { RecurringPage } from '@/features/finances/recurring-page'
import { SavingsPage } from '@/features/finances/savings-page'
import { localToday } from '@/lib/financial-period'

const api = vi.hoisted(() => ({
  listFinance: vi.fn(),
  listAccounts: vi.fn(),
  loadBalances: vi.fn(),
  loadSpending: vi.fn(),
  loadSavingsSnapshot: vi.fn(),
  listSavingsExpenses: vi.fn(),
  saveSavingsMovement: vi.fn(),
  saveSavingsExpense: vi.fn(),
  deleteTransaction: vi.fn(),
  saveAccount: vi.fn(),
  saveTransfer: vi.fn(),
  saveBudget: vi.fn(),
  saveRecurring: vi.fn(),
  saveGoal: vi.fn(),
  deleteFinance: vi.fn(),
  generateRecurring: vi.fn(),
  setRecurringActive: vi.fn(),
}))
vi.mock('@/features/finances/finance-data', () => ({
  ...api,
  financeKey: (owner: string, table: string) => [
    'transactions',
    owner,
    'finance',
    table,
  ],
  balanceKey: (owner: string, date: string) => [
    'transactions',
    owner,
    'finance',
    'accounts',
    'balances',
    date,
  ],
  savingsSnapshotKey: (owner: string, date: string) => [
    'transactions',
    owner,
    'savings-snapshot',
    date,
  ],
  savingsExpensesKey: (owner: string) => [
    'transactions',
    owner,
    'savings-expenses',
  ],
  spendingKey: (owner: string, month: string) => [
    'transactions',
    owner,
    'finance',
    'budgets',
    'spending',
    month,
  ],
}))
vi.mock('@/features/transactions/transaction-data', () => ({
  categoryKey: (owner: string) => ['categories', owner],
  deleteTransaction: api.deleteTransaction,
  saveTransaction: vi.fn(),
  transactionKey: (owner: string) => ['transactions', owner],
  listCategories: async () => [
    {
      id: 'b2d7c6c8-b5bd-4c18-ac5b-3d696ad411ab',
      user_id: 'owner',
      name: 'Groceries',
      kind: 'expense',
    },
  ],
}))
const owner = 'owner'
const category = 'b2d7c6c8-b5bd-4c18-ac5b-3d696ad411ab'
const cash = {
  id: '502acfa5-0fbc-43b9-938d-27bca9a3416e',
  user_id: owner,
  name: 'Cash one',
  kind: 'cash',
  currency: 'NIO',
  opening_balance_minor: 0,
}
const bank = {
  id: '529b11e8-17ec-4446-89e7-5f302d8390fd',
  user_id: owner,
  name: 'Bank one',
  kind: 'bank',
  currency: 'NIO',
  opening_balance_minor: 0,
}
const recurring = {
  id: '22b47123-449d-4160-92d5-52f9bfe61c74',
  user_id: owner,
  kind: 'expense',
  category_id: category,
  account_id: cash.id,
  currency: 'NIO',
  description: 'Rent',
  amount_minor: 100,
  frequency: 'monthly',
  next_due_date: '2026-01-01',
  anchor_day: 1,
  active: true,
}
function show(page: React.ReactNode, entry = '/') {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <LocaleProvider>
          <Routes>
            <Route element={<Outlet context={owner} />}>
              <Route index element={page} />
            </Route>
          </Routes>
        </LocaleProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}
beforeEach(() => {
  vi.resetAllMocks()
  api.listAccounts.mockResolvedValue([cash, bank])
  api.listFinance.mockImplementation(async (_owner: string, table: string) =>
    table === 'accounts'
      ? [cash, bank]
      : table === 'recurring_transactions'
        ? [recurring]
        : [],
  )
  api.loadBalances.mockResolvedValue([
    { id: cash.id, balance: '1250', available: '1000', reserved: '250' },
    { id: bank.id, balance: '0', available: '0', reserved: '0' },
  ])
  api.loadSpending.mockResolvedValue([])
  api.loadSavingsSnapshot.mockResolvedValue([])
  api.listSavingsExpenses.mockResolvedValue([])
  api.saveSavingsMovement.mockResolvedValue('id')
  api.saveSavingsExpense.mockResolvedValue('id')
  api.deleteTransaction.mockResolvedValue(undefined)
  api.saveAccount.mockResolvedValue('id')
  api.saveTransfer.mockResolvedValue('id')
  api.saveBudget.mockResolvedValue('id')
  api.saveRecurring.mockResolvedValue('id')
  api.saveGoal.mockResolvedValue('id')
  api.deleteFinance.mockResolvedValue(undefined)
  api.generateRecurring.mockResolvedValue({ generated: 1, remaining: false })
  api.setRecurringActive.mockResolvedValue(undefined)
})
describe('Finance management', () => {
  it('keeps account setup available when a global transfer shortcut has no eligible account pair', async () => {
    api.listAccounts.mockResolvedValue([cash])
    show(<AccountsPage />, '/?operation=transfer')
    expect(
      await screen.findByText(
        'Create two accounts in the same currency to record a transfer.',
      ),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'New account' })).toBeEnabled(),
    )
    expect(
      screen.queryByRole('heading', { name: 'New transfer' }),
    ).not.toBeInTheDocument()
  })
  it('opens a savings expense from a shortcut while already on the savings page', async () => {
    const user = userEvent.setup()
    show(
      <>
        <Link
          to="/?operation=expense"
          state={{ savingsShortcut: 'new-expense' }}
        >
          Savings shortcut
        </Link>
        <SavingsPage />
      </>,
    )
    await screen.findByRole('heading', { name: 'Savings' })
    await user.click(screen.getByRole('link', { name: 'Savings shortcut' }))
    const editor = await screen.findByRole('dialog', {
      name: 'Pay from savings',
    })
    await user.click(
      within(editor).getByRole('button', { name: 'Close transaction' }),
    )
    await waitFor(() => expect(editor).not.toBeInTheDocument())
    expect(screen.getByRole('heading', { name: 'Savings' })).toBeInTheDocument()
  })
  it('creates a localized account and a transfer', async () => {
    const user = userEvent.setup()
    localStorage.setItem('personal-finance-language', 'es')
    show(
      <>
        <Link
          to="/?operation=transfer"
          state={{ transferShortcut: 'new-transfer' }}
        >
          Transfer shortcut
        </Link>
        <AccountsPage />
      </>,
    )
    await screen.findByText('Cash one')
    const cashCard = screen
      .getByText('Cash one')
      .closest<HTMLElement>('[data-slot=card]')!
    expect(within(cashCard).getByText('Saldo total')).toBeInTheDocument()
    expect(within(cashCard).getByText('Saldo disponible')).toBeInTheDocument()
    expect(within(cashCard).getByText('Ahorros reservados')).toBeInTheDocument()
    expect(await within(cashCard).findByText('NIO 2.50')).toBeInTheDocument()
    await user.click(within(cashCard).getByLabelText('Acciones para Cash one'))
    expect(
      within(cashCard).getByRole('link', {
        name: 'Registrar una transacción para Cash one',
      }),
    ).toHaveAttribute('href', `/transactions?new=1&account=${cash.id}`)
    await user.click(within(cashCard).getByLabelText('Acciones para Cash one'))
    expect(
      screen.getByRole('link', { name: 'Revisar transacciones sin asignar' }),
    ).toHaveAttribute('href', '/transactions?account=unassigned')
    await user.click(screen.getByRole('button', { name: 'Nueva cuenta' }))
    await user.type(
      screen.getByLabelText('Nombre de la cuenta'),
      'Bank savings',
    )
    await user.clear(screen.getByLabelText('Saldo inicial'))
    await user.type(screen.getByLabelText('Saldo inicial'), '-12,50')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() =>
      expect(api.saveAccount).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({ name: 'Bank savings', opening: '-12.50' }),
        undefined,
      ),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Nueva cuenta' }),
      ).not.toBeInTheDocument(),
    )
    await user.click(screen.getByRole('link', { name: 'Transfer shortcut' }))
    await user.selectOptions(screen.getByLabelText('Cuenta de origen'), cash.id)
    await user.selectOptions(
      screen.getByLabelText('Cuenta de destino'),
      bank.id,
    )
    await user.type(screen.getByLabelText('Monto'), '5,25')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() =>
      expect(api.saveTransfer).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({
          from_account_id: cash.id,
          to_account_id: bank.id,
          amount: '5.25',
          currency: 'NIO',
        }),
        undefined,
      ),
    )
  })
  it('creates an expense category budget', async () => {
    const user = userEvent.setup()
    show(<BudgetsPage />)
    await screen.findByText('No budgets for this month.')
    await user.click(await screen.findByRole('button', { name: 'New budget' }))
    await user.selectOptions(screen.getByLabelText('Category'), category)
    await user.type(screen.getByLabelText('Budget limit'), '100.25')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(api.saveBudget).toHaveBeenCalledWith(
        owner,
        {
          category_id: category,
          currency: 'NIO',
          month: localToday().slice(0, 7),
          amount: '100.25',
        },
        undefined,
      ),
    )
  })
  it('creates a recurring template, generates due transactions and pauses a template', async () => {
    const user = userEvent.setup()
    show(<RecurringPage />)
    const card = await screen.findByText('Rent')
    await user.click(
      within(
        screen
          .getByRole('heading', { name: 'Generate due transactions' })
          .closest('[data-slot=card]')!,
      ).getByRole('button', { name: 'Generate' }),
    )
    await waitFor(() =>
      expect(api.generateRecurring).toHaveBeenCalledWith(
        owner,
        localToday(),
        undefined,
      ),
    )
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Generated 1 transaction',
    )
    await user.click(
      within(card.closest('[data-slot=card]')!).getByRole('button', {
        name: 'Pause',
      }),
    )
    await waitFor(() =>
      expect(api.setRecurringActive).toHaveBeenCalledWith(
        owner,
        recurring.id,
        false,
      ),
    )
    await user.click(
      screen.getByRole('button', { name: 'New recurring transaction' }),
    )
    await user.selectOptions(screen.getByLabelText('Category'), category)
    await user.selectOptions(
      screen.getByLabelText('Financial account'),
      cash.id,
    )
    await user.type(screen.getByLabelText('Amount'), '10.25')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(api.saveRecurring).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({
          amount: '10.25',
          frequency: 'monthly',
          active: true,
        }),
        undefined,
      ),
    )
  })
  it('requires an account before generating a legacy recurring template', async () => {
    api.listFinance.mockImplementation(async (_owner: string, table: string) =>
      table === 'recurring_transactions'
        ? [{ ...recurring, account_id: null }]
        : [],
    )
    const user = userEvent.setup()
    show(<RecurringPage />)
    const card = (await screen.findByText('Rent')).closest<HTMLElement>(
      '[data-slot=card]',
    )!
    expect(
      within(card).getByText(
        'Assign an account before generating transactions.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled()
    await user.click(within(card).getByLabelText('Actions for Rent'))
    await user.click(within(card).getByRole('button', { name: 'Edit Rent' }))
    expect(screen.getByLabelText('Financial account')).toHaveValue('')
    await user.selectOptions(
      screen.getByLabelText('Financial account'),
      cash.id,
    )
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(api.saveRecurring).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({ account_id: cash.id }),
        expect.objectContaining({ id: recurring.id }),
      ),
    )
    expect(api.generateRecurring).not.toHaveBeenCalled()
  })
  it('creates a savings goal with automatic progress', async () => {
    const user = userEvent.setup()
    show(<SavingsPage />)
    await screen.findByText('No savings goals yet.')
    await user.click(screen.getByRole('button', { name: 'New savings goal' }))
    await user.type(screen.getByLabelText('Goal name'), 'Emergency fund')
    await user.type(screen.getByLabelText('Target amount'), '1000')
    expect(screen.queryByLabelText('Saved amount')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(api.saveGoal).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({
          name: 'Emergency fund',
          target: '1000',
        }),
        undefined,
      ),
    )
  })
  it('allocates a localized contribution to a goal and updates progress from the ledger', async () => {
    const goal = {
      id: 'd8db3416-c159-435f-ad16-752be787a74b',
      user_id: owner,
      name: 'Emergency fund',
      currency: 'NIO',
      target_minor: 100000,
      saved_minor: 5000,
      target_date: null,
    }
    api.listFinance.mockImplementation(async (_owner: string, table: string) =>
      table === 'savings_goals' ? [goal] : [],
    )
    api.loadSavingsSnapshot.mockResolvedValue([
      { account_id: bank.id, goal_id: goal.id, reserved: '20000' },
    ])
    api.saveSavingsMovement.mockImplementation(async () => {
      api.loadSavingsSnapshot.mockResolvedValue([
        { account_id: bank.id, goal_id: goal.id, reserved: '20000' },
        { account_id: cash.id, goal_id: goal.id, reserved: '10000' },
      ])
      return 'id'
    })
    localStorage.setItem('personal-finance-language', 'es')
    const user = userEvent.setup()
    show(<SavingsPage />)
    const card = (
      await screen.findByText('Emergency fund')
    ).closest<HTMLElement>('[data-slot=card]')!
    const accountDetails = screen.getByText('Ahorros por cuenta (NIO)', {
      selector: 'summary',
    })
    expect(accountDetails.parentElement).not.toHaveAttribute('open')
    await user.click(accountDetails)
    expect(accountDetails.parentElement).toHaveAttribute('open')
    expect(within(card).getByText('20.00%')).toBeInTheDocument()
    expect(
      within(card).getByText(/Ahorros registrados anteriormente/),
    ).toHaveTextContent('NIO 50.00')
    await user.click(
      within(card).getByRole('button', { name: 'Ahorrar para la meta' }),
    )
    expect(screen.getByLabelText('Asignación de ahorros')).toHaveValue(goal.id)
    await user.selectOptions(
      screen.getByLabelText('Cuenta de fondos disponibles'),
      cash.id,
    )
    expect(screen.getByLabelText('Cuenta de ahorros')).toHaveValue(cash.id)
    await user.type(screen.getByLabelText('Monto'), '100,00')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() =>
      expect(api.saveSavingsMovement).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({
          kind: 'contribution',
          from_account_id: cash.id,
          to_account_id: cash.id,
          goal_id: goal.id,
          amount: '100.00',
        }),
        undefined,
      ),
    )
    expect(await within(card).findByText('30.00%')).toBeInTheDocument()
  })
  it('opens a contribution using the account shortcut and records a cross-account withdrawal', async () => {
    const user = userEvent.setup()
    show(
      <>
        <Link
          to="/?operation=withdrawal"
          state={{ savingsShortcut: 'new-withdrawal' }}
        >
          Withdrawal shortcut
        </Link>
        <SavingsPage />
      </>,
      '/?operation=contribution&account=' + cash.id,
    )
    await screen.findByRole('heading', { name: 'Save money' })
    expect(screen.getByLabelText('Available funds account')).toHaveValue(
      cash.id,
    )
    expect(screen.getByLabelText('Savings account')).toHaveValue(cash.id)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('link', { name: 'Withdrawal shortcut' }))
    await user.selectOptions(screen.getByLabelText('Savings account'), cash.id)
    await user.selectOptions(
      screen.getByLabelText('Available funds account'),
      bank.id,
    )
    await user.type(screen.getByLabelText('Amount'), '2.50')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(api.saveSavingsMovement).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({
          kind: 'withdrawal',
          from_account_id: cash.id,
          to_account_id: bank.id,
          goal_id: '',
          amount: '2.50',
        }),
        undefined,
      ),
    )
  })
  it('records a savings-funded expense and edits or removes savings history', async () => {
    const movement = {
      id: '2babdfca-ca37-4194-8bbc-20710b954734',
      user_id: owner,
      kind: 'contribution',
      from_account_id: cash.id,
      to_account_id: cash.id,
      goal_id: null,
      currency: 'NIO',
      amount_minor: 1000,
      movement_date: localToday(),
      description: 'Initial savings',
    }
    api.listFinance.mockImplementation(async (_owner: string, table: string) =>
      table === 'savings_movements' ? [movement] : [],
    )
    api.loadSavingsSnapshot.mockResolvedValue([
      { account_id: cash.id, goal_id: null, reserved: '1000' },
    ])
    const user = userEvent.setup()
    show(<SavingsPage />, '/?operation=expense')
    await screen.findByText('Initial savings')
    await user.type(screen.getByLabelText('Amount'), '3.25')
    await user.selectOptions(
      screen.getByLabelText('Financial account'),
      cash.id,
    )
    await user.selectOptions(screen.getByLabelText('Category'), category)
    await user.click(screen.getByRole('button', { name: 'Save transaction' }))
    await waitFor(() =>
      expect(api.saveSavingsExpense).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({
          kind: 'expense',
          category_id: category,
          account_id: cash.id,
          goal_id: '',
          amount: '3.25',
        }),
        undefined,
      ),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Pay from savings' }),
      ).not.toBeInTheDocument(),
    )
    await user.click(screen.getByLabelText('Actions for Initial savings'))
    await user.click(
      screen.getByRole('button', { name: 'Edit Initial savings' }),
    )
    expect(screen.getByLabelText('Amount')).toHaveValue('10.00')
    await user.clear(screen.getByLabelText('Amount'))
    await user.type(screen.getByLabelText('Amount'), '12.50')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(api.saveSavingsMovement).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({ amount: '12.50' }),
        movement.id,
      ),
    )
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Edit savings contribution' }),
      ).not.toBeInTheDocument(),
    )
    await user.click(screen.getByLabelText('Actions for Initial savings'))
    await user.click(
      screen.getByRole('button', { name: 'Delete Initial savings' }),
    )
    await user.click(screen.getByRole('button', { name: 'Confirm delete' }))
    await waitFor(() =>
      expect(api.deleteFinance).toHaveBeenCalledWith(
        owner,
        'savings_movements',
        movement.id,
      ),
    )
  })
})
