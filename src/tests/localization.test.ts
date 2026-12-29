import { describe, expect, it } from 'vitest'
import {
  translate,
  transactionCount,
  translateError,
  type Message,
} from '@/lib/i18n'
import spanish from '@/lib/i18n/es.json'
import {
  chartDate,
  chartLabel,
  formatCalendarDate,
} from '@/lib/financial-period'
import {
  formatMoney,
  normalizeDecimalInput,
  parseMinorUnits,
} from '@/lib/money'
import { createTransactionSchema } from '@/features/transactions/transaction-domain'
import { formatPercent } from '@/features/reports/report-domain'

describe('Localization', () => {
  it('has matching placeholders in the translation catalog and interpolates user text safely', () => {
    for (const [english, translated] of Object.entries(spanish)) {
      const keys = (text: string) =>
        [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()
      expect(keys(translated), english).toEqual(keys(english))
      expect(translated.trim(), english).not.toBe('')
      expect(translate('en', english as Message)).toBe(english)
    }
    expect(translate('es', 'Edit {name}', { name: 'Groceries $&' })).toBe(
      'Editar Groceries $&',
    )
    expect(translateError('es', 'Unexpected internal server error')).toBe(
      'Ocurrió un error. Inténtalo de nuevo.',
    )
  })
  it('localizes singular and plural transaction counts', () => {
    expect(transactionCount('en', 1)).toBe('1 transaction')
    expect(transactionCount('es', 1)).toBe('1 transacción')
    expect(transactionCount('es', 0)).toBe('0 transacciones')
    expect(transactionCount('es', 2, true)).toBe(
      '2 transacciones en el período seleccionado',
    )
  })
  it('formats calendar dates consistently without time-zone conversion', () => {
    expect(formatCalendarDate('2026-12-27', 'en')).toBe('Dec 27, 2026')
    expect(formatCalendarDate('2026-12-27', 'es')).toBe('27 dic 2026')
    expect(chartLabel(chartDate('2026-12-31'), 'month', 'es')).toBe('dic 2026')
  })
  it('maintains exact signed totals and percentages for both locales', () => {
    for (const locale of ['en', 'es'] as const) {
      expect(formatMoney('18014398509481982', 'NIO', locale)).toBe(
        'NIO 180,143,985,094,819.82',
      )
      expect(formatMoney('-1', 'USD', locale)).toBe('USD -0.01')
      expect(formatPercent(-2n, 3n, locale)).toBe('-66.67%')
    }
  })
  it('normalizes unambiguous Spanish decimals without accepting grouped or excessive precision', () => {
    const base = {
      kind: 'expense',
      category_id: 'b2d7c6c8-b5bd-4c18-ac5b-3d696ad411ab',
      account_id: '52e2aa3a-9927-46ff-9601-123f96b5c79c',
      amount: '2,50',
      currency: 'NIO',
      description: 'Mercado',
      transaction_date: '2026-12-27',
    }
    expect(createTransactionSchema('es').parse(base).amount).toBe('2.50')
    expect(createTransactionSchema('en').safeParse(base).success).toBe(false)
    expect(
      parseMinorUnits(normalizeDecimalInput('90071992547409,91', 'es')),
    ).toBe(Number.MAX_SAFE_INTEGER)
    for (const amount of [
      '1,234',
      '1.234,56',
      '1,234.56',
      '1e3',
      '90071992547409,92',
    ]) {
      expect(
        createTransactionSchema('es').safeParse({ ...base, amount }).success,
      ).toBe(false)
    }
  })
})
