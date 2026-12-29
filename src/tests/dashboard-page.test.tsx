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
import {
  presetRange,
  type DashboardSnapshot,
} from '@/features/dashboard/dashboard-domain'

const load = vi.hoisted(() => vi.fn())
const loadSavings = vi.hoisted(() => vi.fn())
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

function show() {
  const session: Session = {
    access_token: 'test',
    refresh_token: 'test',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id: 'owner-a',
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: '2026-01-01',
    },
  }
  render(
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
})

describe('Dashboard view', () => {
  it('shows combined currency, exact balance totals, recent activity and quick entry', async () => {
    show()
    expect(
      await screen.findByText('USD 180,143,985,094,819.57'),
    ).toBeInTheDocument()
    expect(screen.getByText('USD 180,143,985,094,818.57')).toBeInTheDocument()
    expect(screen.getByText('Demo purchase')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'New transaction' }),
    ).toHaveAttribute('href', '/transactions?new=1')
    expect(load).toHaveBeenCalledWith(
      'owner-a',
      presetRange('this-month'),
      expect.any(AbortSignal),
    )
    const savings = await screen.findByRole('region', {
      name: 'Savings activity',
    })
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
        screen.getByRole('region', { name: 'Savings activity' }),
      ).findByText('USD 700.00'),
    ).toBeInTheDocument()
  })
})
