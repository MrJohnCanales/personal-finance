import { savingsPeriodFixture } from './savings-period-fixture'
import type { SavingsPeriodSelection } from '@/features/finances/savings-period-domain'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import { AuthContext } from '@/features/auth/auth-context'
import { LocaleProvider } from '@/app/locale-provider'
import { ReportsPage } from '@/features/reports/reports-page'
import { PrivacyContext } from '@/app/privacy-context'
import { presetRange } from '@/lib/financial-period'
import {
  previousRange,
  type ReportSnapshot,
  type ReportSelection,
} from '@/features/reports/report-domain'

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
vi.mock('@/features/reports/report-data', () => ({
  loadReport: load,
  reportKey: (owner: string, selection: unknown) => [
    'transactions',
    owner,
    'report',
    selection,
  ],
}))
vi.mock('@/features/reports/report-chart', () => ({
  ReportTrendChart: ({ report }: { report: ReportSnapshot }) => (
    <div role="region" aria-label="Report chart">
      {report.currency} {report.granularity}
    </div>
  ),
}))

const snapshot: ReportSnapshot = {
  currency: 'NIO',
  granularity: 'month',
  current: {
    income: '18014398509481982',
    expenses: '9007199254740991',
    net: '9007199254740991',
    count: 3,
  },
  previous: {
    income: '9007199254740991',
    expenses: '4503599627370495',
    net: '4503599627370496',
    count: 2,
  },
  trend: [
    {
      date: '2026-12-01',
      income: '18014398509481982',
      expenses: '9007199254740991',
      net: '9007199254740991',
      count: 3,
    },
  ],
  categories: [
    {
      id: 'b2d7c6c8-b5bd-4c18-ac5b-3d696ad411ab',
      name: 'Groceries',
      kind: 'expense',
      amount: '9007199254740991',
      count: 1,
    },
  ],
}

function show(hidden = false) {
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
          <LocaleProvider>
            <PrivacyContext.Provider value={{ hidden, toggle: () => {} }}>
              <ReportsPage />
            </PrivacyContext.Provider>
          </LocaleProvider>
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
  load.mockImplementation(
    async (_owner: string, selection: ReportSelection) => ({
      ...snapshot,
      currency: selection.currency ?? 'USD',
      granularity: selection.granularity,
      previous: selection.period === 'all-time' ? null : snapshot.previous,
    }),
  )
})

describe('Reports view', () => {
  it('links a category to its original-currency transaction history and hides report amounts in privacy mode', async () => {
    show(true)
    const link = await screen.findByRole('link', { name: 'Groceries' })
    const url = new URL(link.getAttribute('href')!, 'http://localhost')
    expect(url.pathname).toBe('/transactions')
    expect(url.searchParams.get('category')).toBe(snapshot.categories[0].id)
    expect(url.searchParams.get('filterKind')).toBe('expense')
    expect(url.searchParams.get('currency')).toBeNull()
    expect(url.searchParams.get('from')).toBe(presetRange('this-month').from)
    expect(
      screen.getByText('Financial charts are hidden in privacy mode.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('USD 180,143,985,094,819.82'),
    ).not.toBeInTheDocument()
    expect(screen.queryByText('50.00%')).not.toBeInTheDocument()
    expect(screen.getAllByText('USD ••••').length).toBeGreaterThan(0)
  })
  it('keeps period, currency and trend grouping in one report-control card', async () => {
    show()
    const period = await screen.findByLabelText('Report period')
    const card = period.closest('[data-slot=card]')
    expect(card).not.toBeNull()
    expect(
      screen
        .getByRole('group', { name: 'Report currency' })
        .closest('[data-slot=card]'),
    ).toBe(card)
    expect(
      screen.getByLabelText('Trend grouping').closest('[data-slot=card]'),
    ).toBe(card)
  })
  it('localizes report headings, grouping, percentages and error messages while preserving financial values and category names', async () => {
    localStorage.setItem('personal-finance-language', 'es')
    show()
    expect(
      await screen.findByRole('heading', { name: 'Comparación de períodos' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Detalles del informe mensual' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Groceries')).toBeInTheDocument()
    expect(screen.getByText('100.00% de los gastos')).toBeInTheDocument()
    expect(
      screen.getAllByText('USD 180,143,985,094,819.82').length,
    ).toBeGreaterThan(0)
    const savings = await screen.findByRole('region', {
      name: 'Actividad de ahorros',
    })
    expect(
      await within(savings).findByRole('heading', {
        name: 'Detalles mensuales de ahorros',
      }),
    ).toBeInTheDocument()
    expect(within(savings).getAllByText('USD 200.00').length).toBeGreaterThan(0)
  })
  it('renders exact summaries, comparison, category shares and report details', async () => {
    const user = userEvent.setup()
    show()
    const tables = await screen.findByText('Detailed report tables', {
      selector: 'summary',
    })
    expect(tables.parentElement).not.toHaveAttribute('open')
    await user.click(tables)
    expect(tables.parentElement).toHaveAttribute('open')
    const savingsDisclosure = screen.getByText('Savings activity', {
      selector: 'summary',
    })
    expect(savingsDisclosure.parentElement).not.toHaveAttribute('open')
    await user.click(savingsDisclosure)
    expect(savingsDisclosure.parentElement).toHaveAttribute('open')
    expect(
      await screen.findByRole('heading', { name: 'Period comparison' }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByText('USD 180,143,985,094,819.82').length,
    ).toBeGreaterThan(0)
    expect(screen.getAllByText('50.00%').length).toBeGreaterThan(0)
    expect(screen.getByText('Groceries')).toBeInTheDocument()
    expect(screen.getByText('100.00% of expenses')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Monthly report details' }),
    ).toBeInTheDocument()
    expect(load).toHaveBeenCalledWith(
      'owner-a',
      {
        range: presetRange('this-month'),
        period: 'this-month',
        currency: null,
        granularity: 'month',
      },
      expect.any(AbortSignal),
    )
    const savings = await screen.findByRole('region', {
      name: 'Savings activity',
    })
    expect(
      await within(savings).findByRole('heading', {
        name: 'Savings period comparison',
      }),
    ).toBeInTheDocument()
    expect(
      within(savings).getByRole('region', {
        name: 'Savings period comparison (USD)',
      }),
    ).toBeInTheDocument()
    expect(
      within(savings).getByRole('region', { name: 'Savings trend' }),
    ).toBeInTheDocument()
    expect(loadSavings).toHaveBeenCalledWith(
      'owner-a',
      {
        range: presetRange('this-month'),
        previous: previousRange(presetRange('this-month'), 'this-month'),
        granularity: 'month',
      },
      expect.any(AbortSignal),
    )
  })
  it('switches currency and trend grouping and controls period comparison', async () => {
    const user = userEvent.setup()
    show()
    await screen.findByText('Groceries')
    await user.click(screen.getByRole('button', { name: 'NIO' }))
    await waitFor(() =>
      expect(load).toHaveBeenLastCalledWith(
        'owner-a',
        expect.objectContaining({ currency: 'NIO' }),
        expect.any(AbortSignal),
      ),
    )
    expect(loadSavings).toHaveBeenCalledTimes(1)
    await user.selectOptions(screen.getByLabelText('Trend grouping'), 'year')
    await waitFor(() =>
      expect(load).toHaveBeenLastCalledWith(
        'owner-a',
        expect.objectContaining({ currency: 'NIO', granularity: 'year' }),
        expect.any(AbortSignal),
      ),
    )
    expect(
      await screen.findByRole('heading', { name: 'Yearly report details' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { name: 'Yearly savings details' }),
    ).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Report period'), 'all-time')
    expect(
      await screen.findByText(
        'Choose a bounded date range to compare it with a previous period.',
      ),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(loadSavings).toHaveBeenLastCalledWith(
        'owner-a',
        { range: presetRange('all-time'), previous: null, granularity: 'year' },
        expect.any(AbortSignal),
      ),
    )
    await user.selectOptions(screen.getByLabelText('Report period'), 'custom')
    await user.clear(screen.getByLabelText('From date'))
    await user.type(screen.getByLabelText('From date'), '2026-11-01')
    await user.clear(screen.getByLabelText('To date'))
    await user.type(screen.getByLabelText('To date'), '2026-11-30')
    await user.click(screen.getByRole('button', { name: 'Apply dates' }))
    await waitFor(() =>
      expect(load).toHaveBeenLastCalledWith(
        'owner-a',
        expect.objectContaining({
          period: 'custom',
          range: { from: '2026-11-01', to: '2026-11-30' },
        }),
        expect.any(AbortSignal),
      ),
    )
  })
  it('reports data errors and supports retry', async () => {
    const user = userEvent.setup()
    load.mockRejectedValueOnce(new Error('Unable to load your report.'))
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load your report.',
    )
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Groceries')).toBeInTheDocument()
  })
  it('renders an empty report without inventing savings rates', async () => {
    load.mockResolvedValueOnce({
      ...snapshot,
      current: { income: '0', expenses: '0', net: '0', count: 0 },
      previous: null,
      trend: [],
      categories: [],
    })
    show()
    expect(
      await screen.findByText('No report rows for the selected period.'),
    ).toBeInTheDocument()
    expect(screen.getByText('N/A')).toBeInTheDocument()
    expect(
      screen.getByText('No expense categories with recorded activity.'),
    ).toBeInTheDocument()
  })
})
