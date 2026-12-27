import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Routes, Route, Outlet } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LocaleProvider } from '@/app/locale-provider'
import { AccountsPage } from '@/features/finances/accounts-page'
import { BudgetsPage } from '@/features/finances/budgets-page'
import { RecurringPage } from '@/features/finances/recurring-page'
import { GoalsPage } from '@/features/finances/goals-page'
import { localToday } from '@/lib/financial-period'

const api = vi.hoisted(() => ({
  listFinance: vi.fn(),
  listAccounts: vi.fn(),
  loadBalances: vi.fn(),
  loadSpending: vi.fn(),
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
function show(page: React.ReactNode) {
  render(
    <MemoryRouter>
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
    { id: cash.id, balance: '1250' },
    { id: bank.id, balance: '0' },
  ])
  api.loadSpending.mockResolvedValue([])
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
  it('creates a localized account and a transfer', async () => {
    const user = userEvent.setup()
    localStorage.setItem('personal-finance-language', 'es')
    show(<AccountsPage />)
    await screen.findByText('Cash one')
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
    await user.click(
      screen.getByRole('button', { name: 'Nueva transferencia' }),
    )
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
  it('creates a savings goal and records its saved amount', async () => {
    const user = userEvent.setup()
    show(<GoalsPage />)
    await screen.findByText('No savings goals yet.')
    await user.click(screen.getByRole('button', { name: 'New savings goal' }))
    await user.type(screen.getByLabelText('Goal name'), 'Emergency fund')
    await user.type(screen.getByLabelText('Target amount'), '1000')
    await user.clear(screen.getByLabelText('Saved amount'))
    await user.type(screen.getByLabelText('Saved amount'), '50.25')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(api.saveGoal).toHaveBeenCalledWith(
        owner,
        expect.objectContaining({
          name: 'Emergency fund',
          target: '1000',
          saved: '50.25',
        }),
        undefined,
      ),
    )
  })
})
