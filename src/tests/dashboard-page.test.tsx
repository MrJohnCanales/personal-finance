import { savingsPeriodFixture } from './savings-period-fixture'
import type { SavingsPeriodSelection } from '@/features/finances/savings-period-domain'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import { AuthContext } from '@/features/auth/auth-context'
import { DashboardPage } from '@/features/dashboard/dashboard-page'
import { localToday } from '@/lib/financial-period'
import {
  presetRange,
  type DashboardSnapshot,
} from '@/features/dashboard/dashboard-domain'

const load = vi.hoisted(() => vi.fn())
const loadSavings = vi.hoisted(() => vi.fn())
const plans = vi.hoisted(() => ({
  listFinance: vi.fn(),
  loadSpending: vi.fn(),
  loadSavingsSnapshot: vi.fn(),
}))
vi.mock('@/features/transactions/transaction-data', () => ({
  categoryKey: (owner: string) => ['categories', owner],
  listCategories: async () => [
    { id: 'category', name: 'Groceries', kind: 'expense' },
  ],
}))
vi.mock('@/features/finances/finance-data', () => ({
  financeKey: (owner: string, table: string) => [
    'transactions',
    owner,
    'finance',
    table,
  ],
  spendingKey: (owner: string, month: string) => [
    'transactions',
    owner,
    'finance',
    'budgets',
    'spending',
    month,
  ],
  savingsSnapshotKey: (owner: string, today: string) => [
    'transactions',
    owner,
    'finance',
    'savings_movements',
    'snapshot',
    today,
  ],
  ...plans,
}))
vi.mock('@/features/finances/savings-period-data', () => ({
  savingsPeriodKey: (owner: string, selection: unknown) => [
    'transactions',
    owner,
    'savings-period',
    selection,
  ],
  loadSavingsPeriod: loadSavings,
}))
vi.mock('@/features/dashboard/dashboard-data', () => ({
  loadDashboard: load,
  dashboardKey: (owner: string, range: unknown) => [
    'transactions',
    owner,
    'dashboard',
    range,
  ],
}))
vi.mock('@/features/dashboard/dashboard-charts', () => ({
  DashboardCharts: ({ currency }: { currency: string }) => (
    <div role="region" aria-label="Selected chart currency">
      {currency}
    </div>
  ),
}))

const snapshot: DashboardSnapshot = {
  summaries: [
    {
      currency: 'USD',
      income: '18014398509481982',
      expenses: '125',
      balance: '18014398509481957',
      opening: '100',
      count: 2,
    },
  ],
  granularity: 'day',
  timeline: [],
  categories: [],
  recent: [
    {
      id: 'b2d7c6c8-b5bd-4c18-ac5b-3d696ad411ab',
      currency: 'USD',
      kind: 'expense',
      amount: '123',
      description: 'Demo purchase',
      category: 'Shopping',
      date: '2026-12-27',
    },
  ],
}

function show(owner = 'owner-a') {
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
    <MemoryRouter>
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <AuthContext.Provider
          value={{ session, configured: true, loading: false }}
        >
          <DashboardPage />
        </AuthContext.Provider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  loadSavings.mockImplementation(
    async (_owner: string, selection: SavingsPeriodSelection) =>
      savingsPeriodFixture(selection),
  )
  load.mockResolvedValue(snapshot)
  plans.listFinance.mockImplementation(async (_owner: string, table: string) =>
    table === 'budgets'
      ? [
          {
            id: 'budget',
            category_id: 'category',
            month: `${localToday().slice(0, 7)}-01`,
            currency: 'NIO',
            limit_minor: 10000,
          },
        ]
      : [
          {
            id: 'goal',
            name: 'Emergency fund',
            currency: 'USD',
            target_minor: 20000,
          },
        ],
  )
  plans.loadSpending.mockResolvedValue([{ id: 'budget', spent: '2500' }])
  plans.loadSavingsSnapshot.mockResolvedValue([
    { goal_id: 'goal', account_id: 'account', reserved: '10000' },
  ])
})

describe('Dashboard view', () => {
  it('replaces skeleton placeholders with the loaded financial overview', async () => {
    let finish: (snapshot: DashboardSnapshot) => void = () => {}
    load.mockImplementationOnce(
      () =>
        new Promise<DashboardSnapshot>((resolve) => {
          finish = resolve
        }),
    )
    show()
    expect(
      screen.getByRole('status', {
        name: 'Loading your financial overview...',
      }),
    ).toBeInTheDocument()
    await waitFor(() => expect(load).toHaveBeenCalled())
    finish(snapshot)
    expect(await screen.findByText('Demo purchase')).toBeInTheDocument()
    expect(
      screen.queryByRole('status', {
        name: 'Loading your financial overview...',
      }),
    ).not.toBeInTheDocument()
  })
  it('persists section visibility and order per account and restores the default layout', async () => {
    const user = userEvent.setup()
    const first = show()
    await screen.findByText('Demo purchase')
    await user.click(
      screen.getByRole('button', { name: 'Customize dashboard' }),
    )
    const editor = screen.getByRole('dialog', { name: 'Customize dashboard' })
    await user.click(
      within(editor).getByRole('checkbox', { name: 'Recent transactions' }),
    )
    await user.click(
      within(editor).getByRole('button', {
        name: 'Move Income vs expenses up',
      }),
    )
    await user.click(within(editor).getByRole('button', { name: 'Done' }))
    expect(screen.queryByText('Demo purchase')).not.toBeInTheDocument()
    const cashFlow = screen.getByRole('heading', {
      name: 'Income vs expenses (USD)',
    })
    const balances = screen.getByRole('heading', {
      name: 'Account balances and savings',
    })
    expect(
      cashFlow.compareDocumentPosition(balances) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    first.unmount()
    const other = show('owner-b')
    expect(await screen.findByText('Demo purchase')).toBeInTheDocument()
    other.unmount()
    show()
    await screen.findByRole('heading', { name: 'Income vs expenses (USD)' })
    expect(screen.queryByText('Demo purchase')).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Customize dashboard' }),
    )
    await user.click(screen.getByRole('button', { name: 'Reset dashboard' }))
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(await screen.findByText('Demo purchase')).toBeInTheDocument()
  })
  it('tracks optional onboarding progress and permits dismissal and reopening', async () => {
    const user = userEvent.setup()
    show()
    await user.click(screen.getByRole('button', { name: 'Getting started' }))
    expect(screen.getByText('1 of 5 steps complete')).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', {
        name: 'Mark Create your categories complete',
      }),
    )
    expect(screen.getByText('2 of 5 steps complete')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Create your categories' }),
    ).toHaveAttribute('href', '/transactions/categories')
    await user.click(screen.getByRole('button', { name: 'Dismiss guide' }))
    await user.click(screen.getByRole('button', { name: 'Getting started' }))
    expect(screen.getByText('2 of 5 steps complete')).toBeInTheDocument()
  })
  it('removes completed onboarding from the dashboard and keeps it hidden on return', async () => {
    const user = userEvent.setup()
    const dashboard = show()
    await user.click(screen.getByRole('button', { name: 'Getting started' }))
    for (const step of [
      'Set your reporting currency',
      'Create your categories',
      'Record your first transaction',
      'Create your first budget',
    ]) {
      await user.click(
        screen.getByRole('button', { name: `Mark ${step} complete` }),
      )
    }
    expect(screen.queryByText('Getting started')).not.toBeInTheDocument()
    expect(localStorage.getItem('personal-finance-onboarding:owner-a')).toBe(
      JSON.stringify({
        open: false,
        completed: ['currency', 'categories', 'transaction', 'budget'],
      }),
    )
    dashboard.unmount()
    const returning = show()
    expect(screen.queryByText('Getting started')).not.toBeInTheDocument()
    returning.unmount()
    show('owner-b')
    expect(
      screen.getByRole('button', { name: 'Getting started' }),
    ).toBeInTheDocument()
  })
  it('hides onboarding completed before the update even when saved as open', () => {
    localStorage.setItem(
      'personal-finance-onboarding:owner-a',
      JSON.stringify({
        open: true,
        completed: ['currency', 'categories', 'transaction', 'budget'],
      }),
    )
    show()
    expect(screen.queryByText('Getting started')).not.toBeInTheDocument()
  })
  it('shows current-month budget use and account-backed goal progress in their native currencies', async () => {
    show()
    const budget = (
      await screen.findByRole('heading', { name: 'Monthly budgets' })
    ).parentElement!.parentElement!
    const goals = (
      await screen.findByRole('heading', { name: 'Savings goals' })
    ).parentElement!.parentElement!
    expect(await within(budget).findByText('Groceries')).toBeInTheDocument()
    expect(within(budget).getByText('25.00%')).toBeInTheDocument()
    expect(within(budget).getByText('Spent NIO 25.00')).toBeInTheDocument()
    expect(await within(goals).findByText('Emergency fund')).toBeInTheDocument()
    expect(within(goals).getByText('50.00%')).toBeInTheDocument()
    expect(within(goals).getByText('Saved USD 100.00')).toBeInTheDocument()
  })
  it('shows combined currency, exact balance totals and recent activity without duplicate entry actions', async () => {
    const user = userEvent.setup()
    show()
    const balanceDisclosure = await screen.findByText(
      'Recorded transaction balance',
      { selector: 'summary' },
    )
    expect(balanceDisclosure.parentElement).not.toHaveAttribute('open')
    await user.click(balanceDisclosure)
    expect(balanceDisclosure.parentElement).toHaveAttribute('open')
    expect(
      await screen.findByText('USD 180,143,985,094,819.57'),
    ).toBeInTheDocument()
    expect(screen.getByText('USD 180,143,985,094,818.57')).toBeInTheDocument()
    expect(screen.getByText('Demo purchase')).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'New transaction' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Record expense' }),
    ).not.toBeInTheDocument()
    expect(load).toHaveBeenCalledWith(
      'owner-a',
      presetRange('this-month'),
      expect.any(AbortSignal),
    )
    const savings = await screen.findByRole('region', {
      name: 'Account balances and savings',
    })
    expect((await within(savings).findAllByRole('term'))[0]).toHaveTextContent(
      'Available balance',
    )
    const balanceDetails = await within(savings).findAllByText(
      'Balance and savings details',
      { selector: 'summary p' },
    )
    for (const label of balanceDetails) {
      const disclosure = label.closest('details')
      expect(disclosure).not.toHaveAttribute('open')
      await user.click(label)
      expect(disclosure).toHaveAttribute('open')
    }
    expect(await within(savings).findByText('USD 300.00')).toBeInTheDocument()
    expect(within(savings).getByText('USD 700.00')).toBeInTheDocument()
    expect(within(savings).getAllByText('USD 200.00')).toHaveLength(2)
    expect(within(savings).getByText('NIO 7.00')).toBeInTheDocument()
    expect(loadSavings).toHaveBeenCalledWith(
      'owner-a',
      { range: presetRange('this-month'), previous: null, granularity: null },
      expect.any(AbortSignal),
    )
  })
  it('changes periods, validates custom dates and uses the reporting currency', async () => {
    const user = userEvent.setup()
    show()
    await screen.findByText('Demo purchase')
    await user.selectOptions(
      screen.getByLabelText('Dashboard period'),
      'last-month',
    )
    await waitFor(() =>
      expect(load).toHaveBeenLastCalledWith(
        'owner-a',
        presetRange('last-month'),
        expect.any(AbortSignal),
      ),
    )
    await waitFor(() =>
      expect(loadSavings).toHaveBeenLastCalledWith(
        'owner-a',
        { range: presetRange('last-month'), previous: null, granularity: null },
        expect.any(AbortSignal),
      ),
    )
    await user.selectOptions(
      screen.getByLabelText('Dashboard period'),
      'custom',
    )
    await user.clear(screen.getByLabelText('From date'))
    await user.type(screen.getByLabelText('From date'), '2026-12-02')
    await user.clear(screen.getByLabelText('To date'))
    await user.type(screen.getByLabelText('To date'), '2026-12-01')
    await user.click(screen.getByRole('button', { name: 'Apply dates' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'End date must be on or after start date',
    )
    await user.clear(screen.getByLabelText('To date'))
    await user.type(screen.getByLabelText('To date'), '2026-12-31')
    await user.click(screen.getByRole('button', { name: 'Apply dates' }))
    await waitFor(() =>
      expect(load).toHaveBeenLastCalledWith(
        'owner-a',
        { from: '2026-12-02', to: '2026-12-31' },
        expect.any(AbortSignal),
      ),
    )
    expect(
      await screen.findByText('Financial activity', { selector: 'summary' }),
    ).toBeInTheDocument()
    await user.click(
      screen.getByText('Financial activity', { selector: 'summary' }),
    )
    expect(
      await screen.findByRole('region', { name: 'Selected chart currency' }),
    ).toHaveTextContent('USD')
    await waitFor(() =>
      expect(loadSavings).toHaveBeenLastCalledWith(
        'owner-a',
        {
          range: { from: '2026-12-02', to: '2026-12-31' },
          previous: null,
          granularity: null,
        },
        expect.any(AbortSignal),
      ),
    )
  })
  it('displays an error and retries the dashboard request', async () => {
    const user = userEvent.setup()
    load.mockRejectedValueOnce(new Error('Unable to load your dashboard.'))
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load your dashboard.',
    )
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Demo purchase')).toBeInTheDocument()
  })
  it('leaves native-currency savings available when exchange rates are missing', async () => {
    load.mockRejectedValue(new Error('Set an exchange rate in Settings.'))
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Set an exchange rate in Settings.',
    )
    expect(
      await within(
        screen.getByRole('region', { name: 'Account balances and savings' }),
      ).findByText('USD 700.00'),
    ).toBeInTheDocument()
  })
})
