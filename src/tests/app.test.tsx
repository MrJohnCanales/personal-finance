import { savingsPeriodFixture } from './savings-period-fixture'
import type { SavingsPeriodSelection } from '@/features/finances/savings-period-domain'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import App from '@/App'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@/features/auth/auth-provider'

const finance = vi.hoisted(() => ({
  listAccounts: vi.fn(),
  saveAccount: vi.fn(),
}))

const auth = vi.hoisted(() => ({
  listener: undefined as
    ((event: AuthChangeEvent, session: Session | null) => void) | undefined,
  session: null as Session | null,
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  verifyOtp: vi.fn(),
  updateUser: vi.fn(),
  resetPasswordForEmail: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      ...auth,
      onAuthStateChange: (listener: typeof auth.listener) => {
        auth.listener = listener
        listener?.('INITIAL_SESSION', auth.session)
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                auth.listener = undefined
              },
            },
          },
        }
      },
    },
  },
}))

vi.mock('@/features/transactions/transaction-data', () => ({
  categoryKey: (owner: string) => ['categories', owner],
  transactionKey: (owner: string) => ['transactions', owner],
  listCategories: async () => [],
  listTransactions: async () => ({ rows: [], count: 0 }),
  saveCategory: vi.fn(),
  deleteCategory: vi.fn(),
  saveTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
}))

vi.mock('@/features/finances/finance-data', () => ({
  financeKey: (owner: string, table: string) => [
    'transactions',
    owner,
    'finance',
    table,
  ],
  ...finance,
}))

vi.mock('@/features/dashboard/dashboard-data', () => ({
  dashboardKey: (owner: string, range: unknown) => [
    'transactions',
    owner,
    'dashboard',
    range,
  ],
  loadDashboard: async () => ({
    summaries: ['USD'].map((currency) => ({
      currency,
      income: '0',
      expenses: '0',
      balance: '0',
      opening: '0',
      count: 0,
    })),
    granularity: 'day',
    timeline: [],
    categories: [],
    recent: [],
  }),
}))

vi.mock('@/features/reports/report-data', () => ({
  reportKey: (owner: string, selection: unknown) => [
    'transactions',
    owner,
    'report',
    selection,
  ],
  loadReport: async () => ({
    currency: 'NIO',
    granularity: 'month',
    current: { income: '0', expenses: '0', net: '0', count: 0 },
    previous: null,
    trend: [],
    categories: [],
  }),
}))

vi.mock('@/features/finances/savings-period-data', () => ({
  savingsPeriodKey: (owner: string, selection: unknown) => [
    'transactions',
    owner,
    'savings-period',
    selection,
  ],
  loadSavingsPeriod: async (
    _owner: string,
    selection: SavingsPeriodSelection,
  ) => savingsPeriodFixture(selection),
}))

const session = {
  access_token: 'test-token',
  refresh_token: 'test-refresh',
  expires_in: 3600,
  token_type: 'bearer',
  user: {
    id: 'test-user',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01',
    email: 'test@example.com',
  },
} satisfies Session

function emit(event: AuthChangeEvent, next: Session | null) {
  auth.session = next
  auth.listener?.(event, next)
}

const firstAccount = {
  id: '52e2aa3a-9927-46ff-9601-123f96b5c79c',
  user_id: session.user.id,
  currency: 'NIO',
  name: 'Cash',
  kind: 'cash',
  opening_balance_minor: 0,
}

beforeEach(() => {
  vi.clearAllMocks()
  finance.listAccounts.mockResolvedValue([firstAccount])
  finance.saveAccount.mockResolvedValue(firstAccount.id)
  auth.session = null
  window.history.replaceState(null, '', '/')
  auth.signInWithPassword.mockImplementation(async () => {
    emit('SIGNED_IN', session)
    return { error: null }
  })
  auth.signOut.mockImplementation(async () => {
    emit('SIGNED_OUT', null)
    return { error: null }
  })
  auth.verifyOtp.mockImplementation(async () => {
    emit('SIGNED_IN', session)
    return { error: null }
  })
  auth.updateUser.mockResolvedValue({ error: null })
  auth.resetPasswordForEmail.mockResolvedValue({ error: null })
})

describe('Application and authentication', () => {
  it('requires first-account setup before opening a protected page', async () => {
    auth.session = session
    window.history.replaceState(null, '', '/transactions?new=1')
    finance.listAccounts
      .mockResolvedValueOnce([])
      .mockResolvedValue([firstAccount])
    const user = userEvent.setup()
    render(<App />)
    await screen.findByRole('heading', {
      name: 'Set up your first financial account',
    })
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Cancel' }),
    ).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Language'), 'es')
    expect(
      screen.getByRole('heading', {
        name: 'Configura tu primera cuenta financiera',
      }),
    ).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Idioma'), 'en')
    await user.type(screen.getByLabelText('Account name'), 'Cash')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByRole('heading', { name: 'New transaction' }),
    ).toBeInTheDocument()
    expect(finance.saveAccount).toHaveBeenCalledWith(
      session.user.id,
      expect.objectContaining({ name: 'Cash', opening: '0.00' }),
    )
  })
  it('switches language before sign-in and retains Spanish across routes, refresh and sign-out', async () => {
    const user = userEvent.setup()
    const view = render(<App />)
    await screen.findByRole('heading', { name: 'Sign in' })
    await user.selectOptions(screen.getByLabelText('Language'), 'es')
    expect(
      screen.getByRole('heading', { name: 'Iniciar sesión' }),
    ).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('es')
    expect(document.title).toBe('Finanzas personales')
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(
      await screen.findByText('Ingresa un correo electrónico válido.'),
    ).toBeInTheDocument()
    await user.type(
      screen.getByLabelText('Correo electrónico'),
      'test@example.com',
    )
    await user.type(screen.getByLabelText('Contraseña'), 'example-password')
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    expect(
      await screen.findByRole('heading', { name: 'Panel' }),
    ).toBeInTheDocument()
    for (const page of ['Transacciones', 'Informes', 'Ajustes']) {
      await user.click(screen.getByRole('link', { name: new RegExp(page) }))
      expect(
        await screen.findByRole('heading', { name: page }),
      ).toBeInTheDocument()
    }
    expect(localStorage.getItem('personal-finance-language')).toBe('es')
    view.unmount()
    render(<App />)
    expect(
      await screen.findByRole('heading', { name: 'Ajustes' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(
      await screen.findByRole('heading', { name: 'Iniciar sesión' }),
    ).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Idioma'), 'en')
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(localStorage.getItem('personal-finance-language')).toBe('en')
  })

  it('selects Spanish from an invitation link without consuming the token automatically', async () => {
    window.history.replaceState(
      null,
      '',
      '/auth/confirm#token_hash=test-hash&type=invite&lang=es',
    )
    const user = userEvent.setup()
    render(<App />)
    expect(
      await screen.findByRole('heading', { name: 'Aceptar invitación' }),
    ).toBeInTheDocument()
    expect(auth.verifyOtp).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(
      await screen.findByRole('heading', { name: 'Elige una contraseña' }),
    ).toBeInTheDocument()
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      token_hash: 'test-hash',
      type: 'invite',
    })
    expect(window.location.hash).toBe('')
    expect(localStorage.getItem('personal-finance-language')).toBe('es')
  })
  it('redirects anonymous users and signs in with validated credentials', async () => {
    window.history.replaceState(null, '', '/transactions')
    const user = userEvent.setup()
    render(<App />)
    expect(
      await screen.findByRole('heading', { name: 'Sign in' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(auth.signInWithPassword).not.toHaveBeenCalled()
    await user.type(
      screen.getByRole('textbox', { name: 'Email' }),
      'test@example.com',
    )
    await user.type(screen.getByLabelText('Password'), 'example-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(
      await screen.findByRole('heading', { name: 'Dashboard' }),
    ).toBeInTheDocument()
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'test@example.com',
      password: 'example-password',
    })
  })

  it('restores a session, navigates and signs out', async () => {
    auth.session = session
    const user = userEvent.setup()
    render(<App />)
    expect(
      await screen.findByRole('heading', { name: 'Dashboard' }),
    ).toBeInTheDocument()
    for (const page of ['Transactions', 'Reports', 'Settings']) {
      await user.click(screen.getByRole('link', { name: new RegExp(page) }))
      expect(screen.getByRole('heading', { name: page })).toBeInTheDocument()
    }
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(
      await screen.findByRole('heading', { name: 'Sign in' }),
    ).toBeInTheDocument()
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('persists theme preferences', async () => {
    auth.session = session
    window.history.replaceState(null, '', '/settings')
    const user = userEvent.setup()
    const view = render(<App />)
    await user.click(await screen.findByRole('radio', { name: 'Dark' }))
    expect(document.documentElement).toHaveClass('dark')
    view.unmount()
    render(<App />)
    expect(await screen.findByRole('radio', { name: 'Dark' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'System' }))
    expect(localStorage.getItem('personal-finance-theme')).toBe('system')
  })

  it('requires explicit confirmation of an invitation and sets a password', async () => {
    window.history.replaceState(
      null,
      '',
      '/auth/confirm#token_hash=test-hash&type=invite',
    )
    const user = userEvent.setup()
    render(<App />)
    expect(auth.verifyOtp).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(
      await screen.findByRole('heading', { name: 'Choose a password' }),
    ).toBeInTheDocument()
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      token_hash: 'test-hash',
      type: 'invite',
    })
    expect(window.location.hash).toBe('')
    await user.type(screen.getByLabelText('New password'), 'example-password')
    await user.type(
      screen.getByLabelText('Confirm password'),
      'example-password',
    )
    await user.click(screen.getByRole('button', { name: 'Save password' }))
    expect(
      await screen.findByRole('heading', { name: 'Dashboard' }),
    ).toBeInTheDocument()
    expect(auth.updateUser).toHaveBeenCalledWith({
      password: 'example-password',
    })
  })

  it('requests recovery with a generic confirmation', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(
      await screen.findByRole('link', { name: 'Forgot password?' }),
    )
    await user.type(
      screen.getByRole('textbox', { name: 'Email' }),
      'test@example.com',
    )
    await user.click(screen.getByRole('button', { name: 'Send recovery link' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'If an account exists',
    )
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('test@example.com')
  })

  it('confirms a recovery link and allows a new password', async () => {
    window.history.replaceState(
      null,
      '',
      '/auth/confirm#token_hash=recovery-hash&type=recovery',
    )
    const user = userEvent.setup()
    render(<App />)
    expect(auth.verifyOtp).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(
      await screen.findByRole('heading', { name: 'Choose a password' }),
    ).toBeInTheDocument()
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      token_hash: 'recovery-hash',
      type: 'recovery',
    })
    await user.type(screen.getByLabelText('New password'), 'recovered-password')
    await user.type(
      screen.getByLabelText('Confirm password'),
      'recovered-password',
    )
    await user.click(screen.getByRole('button', { name: 'Save password' }))
    expect(
      await screen.findByRole('heading', { name: 'Dashboard' }),
    ).toBeInTheDocument()
  })

  it('rejects an expired confirmation link without granting access', async () => {
    window.history.replaceState(
      null,
      '',
      '/auth/confirm#token_hash=expired&type=recovery',
    )
    auth.verifyOtp.mockResolvedValueOnce({ error: { code: 'otp_expired' } })
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'invalid or expired',
    )
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(window.location.hash).toBe('')
  })

  it('removes protected content after an external sign-out', async () => {
    auth.session = session
    render(<App />)
    await screen.findByRole('heading', { name: 'Dashboard' })
    act(() => emit('SIGNED_OUT', null))
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Sign in' }),
      ).toBeInTheDocument(),
    )
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('clears private query state on identity changes and logout', () => {
    auth.session = session
    const queryClient = new QueryClient()
    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <div />
        </AuthProvider>
      </QueryClientProvider>,
    )
    queryClient.setQueryData(['private'], 'owner A data')
    act(() => emit('TOKEN_REFRESHED', session))
    expect(queryClient.getQueryData(['private'])).toBe('owner A data')
    act(() =>
      emit('SIGNED_IN', {
        ...session,
        user: { ...session.user, id: 'other-user' },
      }),
    )
    expect(queryClient.getQueryData(['private'])).toBeUndefined()
    queryClient.setQueryData(['private'], 'owner B data')
    act(() => emit('SIGNED_OUT', null))
    expect(queryClient.getQueryData(['private'])).toBeUndefined()
  })

  it('handles unknown routes', () => {
    window.history.replaceState(null, '', '/missing')
    render(<App />)
    expect(
      screen.getByRole('heading', { name: 'Page not found' }),
    ).toBeInTheDocument()
  })
})
