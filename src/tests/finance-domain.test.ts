import { describe, expect, it } from 'vitest'
import {
  accountSchema,
  budgetSchema,
  compareBudgetUsage,
  goalSchema,
  parseBalance,
  progressWidth,
  transferSchema,
  recurringSchema,
  savingsMovementSchema,
  savingsExpenseSchema,
} from '@/features/finances/finance-domain'

const category = 'b2d7c6c8-b5bd-4c18-ac5b-3d696ad411ab'
const account = '502acfa5-0fbc-43b9-938d-27bca9a3416e'
const destination = '529b11e8-17ec-4446-89e7-5f302d8390fd'
describe('Finance domain validation', () => {
  it('prioritizes over-limit and nearly exhausted budgets using exact ratios', () => {
    const rows = [
      { spent: undefined, limit: 100n },
      { spent: '90', limit: 100n },
      { spent: '9007199254740992', limit: 9007199254740991n },
      { spent: '9007199254740990', limit: 9007199254740991n },
    ]
    expect(rows.sort(compareBudgetUsage).map((row) => row.spent)).toEqual([
      '9007199254740992',
      '9007199254740990',
      '90',
      undefined,
    ])
  })
  it('supports signed and zero opening balances with exact localized amounts', () => {
    expect(parseBalance('-0.01')).toBe(-1)
    expect(parseBalance('0.00')).toBe(0)
    expect(parseBalance('-90071992547409.91')).toBe(-Number.MAX_SAFE_INTEGER)
    expect(parseBalance('90071992547409.92')).toBeNull()
    expect(
      accountSchema('es').parse({
        name: 'Credit',
        kind: 'credit',
        currency: 'USD',
        opening: '-12,34',
      }).opening,
    ).toBe('-12.34')
  })
  it('validates same-account transfers and currency amounts', () => {
    const values = {
      from_account_id: account,
      to_account_id: destination,
      currency: 'NIO',
      amount: '12,25',
      transfer_date: '2026-12-27',
      description: '',
    }
    expect(transferSchema('es').parse(values).amount).toBe('12.25')
    expect(
      transferSchema('es').safeParse({ ...values, to_account_id: account })
        .success,
    ).toBe(false)
    expect(
      transferSchema('en').safeParse({ ...values, amount: '0' }).success,
    ).toBe(false)
  })
  it('validates budget months, savings goals and recurring schedules', () => {
    expect(
      budgetSchema('en').safeParse({
        category_id: category,
        currency: 'NIO',
        month: '2026-13',
        amount: '1',
      }).success,
    ).toBe(false)
    expect(
      budgetSchema('es').parse({
        category_id: category,
        currency: 'NIO',
        month: '2026-12',
        amount: '5,25',
      }).amount,
    ).toBe('5.25')
    expect(
      goalSchema('en').safeParse({
        name: 'Goal',
        currency: 'USD',
        target: '-1',
        target_date: '',
      }).success,
    ).toBe(false)
    expect(
      goalSchema('en').safeParse({
        name: 'Goal',
        currency: 'USD',
        target: '100',
        target_date: '',
      }).success,
    ).toBe(true)
    expect(
      recurringSchema('en').safeParse({
        kind: 'income',
        category_id: category,
        account_id: account,
        amount: '10',
        currency: 'USD',
        description: '',
        frequency: 'monthly',
        next_due_date: '2028-02-29',
        active: true,
      }).success,
    ).toBe(true)
  })
  it('accepts same-account savings and normalizes localized exact amounts', () => {
    const values = {
      kind: 'contribution',
      from_account_id: account,
      to_account_id: account,
      goal_id: '',
      currency: 'USD',
      amount: '300,25',
      movement_date: '2026-12-28',
      description: 'Savings',
    }
    expect(savingsMovementSchema('es').parse(values).amount).toBe('300.25')
    expect(
      savingsMovementSchema('es').safeParse({
        ...values,
        kind: 'withdrawal',
        to_account_id: destination,
        goal_id: category,
      }).success,
    ).toBe(true)
    for (const amount of ['0', '-1', '1,001', '90071992547409,92']) {
      expect(
        savingsMovementSchema('es').safeParse({ ...values, amount }).success,
      ).toBe(false)
    }
    const payment = {
      kind: 'expense',
      category_id: category,
      account_id: account,
      goal_id: '',
      currency: 'USD',
      amount: '100.25',
      description: '',
      transaction_date: '2026-12-28',
    }
    expect(savingsExpenseSchema('en').safeParse(payment).success).toBe(true)
    expect(
      savingsExpenseSchema('en').safeParse({ ...payment, kind: 'income' })
        .success,
    ).toBe(false)
  })
  it('caps progress visuals at the target with exact basis points', () => {
    expect(progressWidth(1n, 3n)).toBe('33.33%')
    expect(progressWidth(11n, 10n)).toBe('100%')
    expect(progressWidth(0n, 100n)).toBe('0%')
  })
})
