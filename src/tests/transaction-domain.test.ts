import { describe, expect, it } from 'vitest'
import {
  categorySchema,
  decimalAmount,
  displayAmount,
  filterSchema,
  defaultFilters,
  filtersFromSearch,
  filtersToSearch,
  parseMinorUnits,
  transactionSchema,
} from '@/features/transactions/transaction-domain'

describe('Financial input', () => {
  it('keeps private description search out of drill-down URLs', () => {
    const params = filtersToSearch(new URLSearchParams('search=old'), {
      ...defaultFilters,
      search: 'private description',
      kind: 'expense',
      from: '2026-12-01',
      to: '2026-12-31',
    })
    expect(params.has('search')).toBe(false)
    expect(filtersFromSearch(params)).toEqual({
      ...defaultFilters,
      kind: 'expense',
      from: '2026-12-01',
      to: '2026-12-31',
    })
  })
  it.each([
    ['0.01', 1],
    ['0.10', 10],
    ['1234.56', 123456],
    [' 12.3 ', 1230],
    ['90071992547409.91', Number.MAX_SAFE_INTEGER],
  ])('converts %s to exact minor units', (value, expected) => {
    expect(parseMinorUnits(value)).toBe(expected)
  })

  it.each([
    '',
    '0',
    '-1',
    '1.005',
    '1e3',
    '1,000',
    '90071992547409.92',
    'Infinity',
  ])('rejects amount %s', (value) => {
    expect(parseMinorUnits(value)).toBeNull()
  })

  it('formats the full safe integer range without losing cents', () => {
    expect(decimalAmount(Number.MAX_SAFE_INTEGER)).toBe('90071992547409.91')
    expect(displayAmount(Number.MAX_SAFE_INTEGER)).toBe('90,071,992,547,409.91')
  })

  it('validates categories and calendar dates', () => {
    expect(categorySchema.parse({ name: ' Food ', kind: 'expense' }).name).toBe(
      'Food',
    )
    expect(
      categorySchema.safeParse({ name: '  ', kind: 'income' }).success,
    ).toBe(false)
    const values = {
      kind: 'expense',
      category_id: 'b2d7c6c8-b5bd-4c18-ac5b-3d696ad411ab',
      account_id: '52e2aa3a-9927-46ff-9601-123f96b5c79c',
      amount: '1.23',
      currency: 'NIO',
      description: '',
      transaction_date: '2028-02-29',
    }
    expect(transactionSchema.safeParse(values).success).toBe(true)
    expect(
      transactionSchema.safeParse({ ...values, account_id: '' }).success,
    ).toBe(false)
    expect(
      transactionSchema.safeParse({ ...values, account_id: undefined }).success,
    ).toBe(false)
    expect(
      transactionSchema.safeParse({ ...values, transaction_date: '2027-02-29' })
        .success,
    ).toBe(false)
    expect(
      filterSchema.safeParse({
        ...defaultFilters,
        from: '2026-12-02',
        to: '2026-12-01',
      }).success,
    ).toBe(false)
  })
})
