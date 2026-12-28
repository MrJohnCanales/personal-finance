import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { LocaleProvider } from '@/app/locale-provider'
import { AuthContext } from '@/features/auth/auth-context'
import { CurrencyPreferences } from '@/features/settings/currency-preferences'
import { parseExchangeRate, formatExchangeRate } from '@/lib/exchange-rate'

const rpc = vi.hoisted(() => vi.fn(async () => ({ error: null })))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          abortSignal: () => ({
            single: async () => ({
              data: { preferred_currency: 'USD', exchange_rate: null },
              error: null,
            }),
          }),
        }),
      }),
    }),
    rpc,
  },
}))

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

function show() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AuthContext.Provider
        value={{ session, configured: true, loading: false }}
      >
        <LocaleProvider>
          <CurrencyPreferences />
        </LocaleProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
}

describe('Currency preferences', () => {
  it('parses exact rate units and localized decimal input', () => {
    expect(parseExchangeRate('36.5000', 'en')).toBe(365000)
    expect(parseExchangeRate('36,5123', 'es')).toBe(365123)
    expect(formatExchangeRate(365123)).toBe('36.5123')
    expect(parseExchangeRate('0', 'en')).toBeNull()
    expect(parseExchangeRate('36.12345', 'en')).toBeNull()
  })
  it('defaults to USD, rejects missing rates and saves the selected currency and scaled rate', async () => {
    rpc.mockClear()
    const user = userEvent.setup()
    show()
    const currency = await screen.findByLabelText('Reporting currency')
    expect(currency).toHaveValue('USD')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter a positive exchange rate',
    )
    expect(rpc).not.toHaveBeenCalled()
    await user.type(
      screen.getByLabelText('Exchange rate (NIO per USD)'),
      '36.5123',
    )
    await user.selectOptions(currency, 'NIO')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('save_currency_preferences', {
        p_owner: 'owner-a',
        p_currency: 'NIO',
        p_rate: 365123,
      }),
    )
    expect(
      await screen.findByText('Currency preferences saved.'),
    ).toBeInTheDocument()
  })
  it('localizes labels and accepts a Spanish decimal comma', async () => {
    rpc.mockClear()
    localStorage.setItem('personal-finance-language', 'es')
    const user = userEvent.setup()
    show()
    const rate = await screen.findByLabelText('Tipo de cambio (NIO por USD)')
    await user.type(rate, '36,50')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('save_currency_preferences', {
        p_owner: 'owner-a',
        p_currency: 'USD',
        p_rate: 365000,
      }),
    )
  })
})
