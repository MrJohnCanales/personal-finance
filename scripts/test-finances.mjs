import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { createServer } from 'vite'
import { assertIntegrationTarget } from './integration-target.mjs'

const env = process.env
const url = env.VITE_SUPABASE_URL
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
assert.ok(
  url &&
    key &&
    env.TEST_USER_A_EMAIL &&
    env.TEST_USER_A_PASSWORD &&
    env.TEST_USER_B_EMAIL &&
    env.TEST_USER_B_PASSWORD,
  'Configure two dedicated integration test accounts.',
)
assertIntegrationTarget()
const server = await createServer({
  server: { middlewareMode: true, watch: null },
  appType: 'custom',
})
const options = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
}
let a, b, anon, owner, other
const cleanupA = {
  accounts: [],
  transfers: [],
  budgets: [],
  recurring_transactions: [],
  savings_goals: [],
  transactions: [],
  categories: [],
}
const cleanupB = { accounts: [] }
const signal = new AbortController().signal
const marker = 'M6 test ' + randomUUID()
const today = new Date()
const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
const day = month + '-01'
const date = `${month}-${String(today.getDate()).padStart(2, '0')}`
function track(table, id) {
  cleanupA[table].push(id)
  return id
}
function valid(result, label) {
  assert.ok(
    !result.error,
    label + ' (' + (result.error?.code ?? 'unknown') + ')',
  )
  return result.data
}
function reject(result, code, label) {
  assert.equal(result.error?.code, code, label)
}
function deny(result, label) {
  assert.ok(
    result.error?.code === '42501' ||
      (!result.error && Array.isArray(result.data) && result.data.length === 0),
    label,
  )
}
async function signIn(client, email, password) {
  const result = await client.auth.signInWithPassword({ email, password })
  assert.ok(
    !result.error && result.data.user,
    'Test account authentication failed.',
  )
  return result.data.user.id
}
try {
  const [clientModule, finance, transactions] = await Promise.all([
    server.ssrLoadModule('/src/lib/supabase.ts'),
    server.ssrLoadModule('/src/features/finances/finance-data.ts'),
    server.ssrLoadModule('/src/features/transactions/transaction-data.ts'),
  ])
  a = clientModule.supabase
  assert.ok(a, 'Use a valid Supabase URL and public API key.')
  b = createClient(url, key, options)
  anon = createClient(url, key, options)
  owner = await signIn(a, env.TEST_USER_A_EMAIL, env.TEST_USER_A_PASSWORD)
  other = await signIn(b, env.TEST_USER_B_EMAIL, env.TEST_USER_B_PASSWORD)
  assert.notEqual(owner, other, 'Use distinct accounts.')
  const income = track(
    'categories',
    await transactions.saveCategory(owner, {
      name: marker + ' income',
      kind: 'income',
    }),
  )
  const expense = track(
    'categories',
    await transactions.saveCategory(owner, {
      name: marker + ' expense',
      kind: 'expense',
    }),
  )
  const cash = track(
    'accounts',
    await finance.saveAccount(owner, {
      name: marker + ' cash',
      kind: 'cash',
      currency: 'NIO',
      opening: '1000.00',
    }),
  )
  const bank = track(
    'accounts',
    await finance.saveAccount(owner, {
      name: marker + ' bank',
      kind: 'bank',
      currency: 'NIO',
      opening: '0',
    }),
  )
  const usd = track(
    'accounts',
    await finance.saveAccount(owner, {
      name: marker + ' usd',
      kind: 'bank',
      currency: 'USD',
      opening: '-10.01',
    }),
  )
  const otherAccount = valid(
    await b
      .from('accounts')
      .insert({
        name: marker + ' other',
        kind: 'cash',
        currency: 'NIO',
        opening_balance_minor: 0,
      })
      .select('id')
      .single(),
    'Other account',
  ).id
  cleanupB.accounts.push(otherAccount)
  const base = {
    description: marker,
    transaction_date: day,
    currency: 'NIO',
    account_id: cash,
  }
  track(
    'transactions',
    await transactions.saveTransaction(owner, {
      ...base,
      kind: 'income',
      category_id: income,
      amount: '25.01',
    }),
  )
  const assigned = track(
    'transactions',
    await transactions.saveTransaction(owner, {
      ...base,
      kind: 'expense',
      category_id: expense,
      amount: '3.02',
    }),
  )
  track(
    'transactions',
    await transactions.saveTransaction(owner, {
      ...base,
      kind: 'expense',
      category_id: expense,
      currency: 'USD',
      account_id: usd,
      amount: '0.99',
    }),
  )
  const accountHistory = await transactions.listTransactions(
    owner,
    {
      search: marker,
      kind: '',
      currency: '',
      category: '',
      account: cash,
      from: day,
      to: date,
      sort: 'newest',
    },
    0,
    signal,
  )
  assert.equal(accountHistory.count, 2, 'Account-filtered transaction count')
  assert.ok(
    accountHistory.rows.every((row) => row.account_id === cash),
    'Only transactions from selected account',
  )
  const before = valid(
    await a.rpc('dashboard_snapshot', {
      p_owner: owner,
      p_from: day,
      p_to: date,
    }),
    'Currency-scoped dashboard snapshot',
  )
  const transfer = track(
    'transfers',
    await finance.saveTransfer(owner, {
      from_account_id: cash,
      to_account_id: bank,
      currency: 'NIO',
      amount: '10.03',
      transfer_date: day,
      description: marker,
    }),
  )
  const after = valid(
    await a.rpc('dashboard_snapshot', {
      p_owner: owner,
      p_from: day,
      p_to: date,
    }),
    'Currency-scoped dashboard snapshot',
  )
  assert.deepEqual(
    after.summaries,
    before.summaries,
    'Transfers must not alter dashboard income, expenses or recorded balance.',
  )
  let balances = await finance.loadBalances(owner, date, signal)
  assert.equal(
    balances.find((row) => row.id === cash)?.balance,
    '101196',
    'Cash exact balance',
  )
  assert.equal(
    balances.find((row) => row.id === bank)?.balance,
    '1003',
    'Bank exact balance',
  )
  assert.equal(
    balances.find((row) => row.id === usd)?.balance,
    '-1100',
    'USD negative balance',
  )
  await finance.saveTransfer(
    owner,
    {
      from_account_id: cash,
      to_account_id: bank,
      currency: 'NIO',
      amount: '12.03',
      transfer_date: day,
      description: marker,
    },
    transfer,
  )
  balances = await finance.loadBalances(owner, date, signal)
  assert.equal(
    balances.find((row) => row.id === bank)?.balance,
    '1203',
    'Edited transfer balance',
  )
  reject(
    await a.from('transfers').insert({
      from_account_id: cash,
      to_account_id: usd,
      currency: 'NIO',
      amount_minor: 1,
      transfer_date: day,
    }),
    '23503',
    'Mismatched transfer currency',
  )
  reject(
    await a.from('transfers').insert({
      from_account_id: cash,
      to_account_id: cash,
      currency: 'NIO',
      amount_minor: 1,
      transfer_date: day,
    }),
    '23514',
    'Self transfer',
  )
  reject(
    await a.from('transfers').insert({
      from_account_id: cash,
      to_account_id: otherAccount,
      currency: 'NIO',
      amount_minor: 1,
      transfer_date: day,
    }),
    '23503',
    'Cross-owner transfer',
  )
  reject(
    await a
      .from('transactions')
      .update({ account_id: otherAccount })
      .eq('id', assigned),
    '23503',
    'Cross-owner transaction assignment',
  )
  reject(
    await a.from('transactions').update({ account_id: usd }).eq('id', assigned),
    '23503',
    'Cross-currency transaction assignment',
  )
  reject(
    await a.from('accounts').delete().eq('id', cash),
    '23503',
    'Referenced account deletion',
  )

  const budget = track(
    'budgets',
    await finance.saveBudget(owner, {
      category_id: expense,
      currency: 'NIO',
      month,
      amount: '5.00',
    }),
  )
  let spending = await finance.loadSpending(owner, month, signal)
  assert.equal(
    spending.find((row) => row.id === budget)?.spent,
    '302',
    'Monthly NIO budget excludes USD expense',
  )
  await finance.saveBudget(
    owner,
    { category_id: expense, currency: 'NIO', month, amount: '10.00' },
    budget,
  )
  reject(
    await a.from('budgets').insert({
      category_id: income,
      kind: 'expense',
      currency: 'NIO',
      month: day,
      limit_minor: 100,
    }),
    '23503',
    'Income-category budget',
  )
  reject(
    await a.from('budgets').insert({
      category_id: expense,
      kind: 'expense',
      currency: 'NIO',
      month: day,
      limit_minor: 100,
    }),
    '23505',
    'Duplicate monthly budget',
  )

  const goal = track(
    'savings_goals',
    await finance.saveGoal(owner, {
      name: marker + ' goal',
      currency: 'USD',
      target: '100.00',
      saved: '5.25',
      target_date: '',
    }),
  )
  await finance.saveGoal(
    owner,
    {
      name: marker + ' goal',
      currency: 'USD',
      target: '100.00',
      saved: '10.50',
      target_date: date,
    },
    goal,
  )
  const goals = await finance.listFinance(owner, 'savings_goals', signal)
  assert.equal(
    goals.find((row) => row.id === goal)?.saved_minor,
    1050,
    'Exact manually tracked goal progress',
  )
  reject(
    await a.from('savings_goals').update({ saved_minor: -1 }).eq('id', goal),
    '23514',
    'Negative goal savings',
  )

  const rule = track(
    'recurring_transactions',
    await finance.saveRecurring(owner, {
      kind: 'expense',
      category_id: expense,
      account_id: cash,
      currency: 'NIO',
      amount: '1.01',
      description: marker,
      frequency: 'monthly',
      next_due_date: '2026-01-31',
      active: true,
    }),
  )
  const concurrent = await Promise.all([
    finance.generateRecurring(owner, '2026-03-31', rule),
    finance.generateRecurring(owner, '2026-03-31', rule),
  ])
  assert.equal(
    concurrent.reduce((sum, result) => sum + result.generated, 0),
    3,
    'Concurrent generation must create exactly three occurrences',
  )
  const occurrences = valid(
    await a
      .from('transactions')
      .select('id,recurring_due_date,amount_minor')
      .eq('user_id', owner)
      .eq('recurring_id', rule)
      .order('recurring_due_date'),
    'Generated transactions',
  )
  assert.deepEqual(
    occurrences.map((row) => row.recurring_due_date),
    ['2026-01-31', '2026-02-28', '2026-03-31'],
    'Monthly anchor dates',
  )
  assert.ok(
    occurrences.every((row) => row.amount_minor === 101),
    'Exact generated amounts',
  )
  let template = (
    await finance.listFinance(owner, 'recurring_transactions', signal)
  ).find((row) => row.id === rule)
  assert.equal(
    template?.next_due_date,
    '2026-04-30',
    'Monthly schedule advanced',
  )
  await finance.setRecurringActive(owner, rule, false)
  assert.equal(
    (await finance.generateRecurring(owner, '2026-04-30', rule)).generated,
    0,
    'Paused template cannot generate',
  )
  await finance.setRecurringActive(owner, rule, true)
  assert.equal(
    (await finance.generateRecurring(owner, '2026-04-30', rule)).generated,
    1,
    'Resumed template generates next occurrence',
  )
  template = (
    await finance.listFinance(owner, 'recurring_transactions', signal)
  ).find((row) => row.id === rule)
  assert.equal(
    template?.next_due_date,
    '2026-05-31',
    'Original day preserved after clamped month',
  )
  reject(
    await a.from('recurring_transactions').delete().eq('id', rule),
    '23503',
    'Template with history cannot be deleted',
  )
  const weekly = track(
    'recurring_transactions',
    await finance.saveRecurring(owner, {
      kind: 'income',
      category_id: income,
      account_id: bank,
      currency: 'NIO',
      amount: '2.01',
      description: marker,
      frequency: 'weekly',
      next_due_date: '2026-03-01',
      active: true,
    }),
  )
  assert.equal(
    (await finance.generateRecurring(owner, '2026-03-15', weekly)).generated,
    3,
    'Weekly occurrences',
  )
  assert.equal(
    (await finance.generateRecurring(owner, '2026-03-15', weekly)).generated,
    0,
    'Weekly retry creates no duplicates',
  )
  console.log(
    'Account CRUD, transfer balances, budgets, savings and recurring generation checks passed.',
  )

  for (const [table, id] of [
    ['accounts', cash],
    ['transfers', transfer],
    ['budgets', budget],
    ['recurring_transactions', rule],
    ['savings_goals', goal],
  ]) {
    const record = valid(
      await a.from(table).select('*').eq('id', id).single(),
      'Own financial record',
    )
    deny(
      await b.from(table).select('id').eq('id', id),
      'Cross-owner read ' + table,
    )
    deny(
      await b.from(table).update({ user_id: other }).eq('id', id).select(),
      'Cross-owner update ' + table,
    )
    deny(
      await b.from(table).delete().eq('id', id).select(),
      'Cross-owner delete ' + table,
    )
    const forged = { ...record, id: randomUUID(), user_id: owner }
    reject(await b.from(table).insert(forged), '42501', 'Forged owner ' + table)
    deny(await anon.from(table).select('id'), 'Anonymous read ' + table)
    reject(
      await anon.from(table).insert(forged),
      '42501',
      'Anonymous insert ' + table,
    )
    reject(
      await anon.from(table).update({ user_id: owner }).eq('id', id),
      '42501',
      'Anonymous update ' + table,
    )
    reject(
      await anon.from(table).delete().eq('id', id),
      '42501',
      'Anonymous delete ' + table,
    )
  }
  reject(
    await b.from('budgets').insert({
      category_id: expense,
      kind: 'expense',
      currency: 'NIO',
      month: day,
      limit_minor: 100,
    }),
    '23503',
    'Cross-owner budget category',
  )
  reject(
    await b.from('recurring_transactions').insert({
      category_id: expense,
      account_id: otherAccount,
      kind: 'expense',
      currency: 'NIO',
      amount_minor: 100,
      frequency: 'weekly',
      next_due_date: day,
      anchor_day: 1,
    }),
    '23503',
    'Cross-owner recurring category',
  )
  for (const [rpc, args] of [
    ['account_balances', { p_owner: owner, p_to: date }],
    ['budget_snapshot', { p_owner: owner, p_month: day }],
    [
      'generate_due_transactions',
      { p_owner: owner, p_through: date, p_template: rule },
    ],
  ]) {
    reject(await b.rpc(rpc, args), '42501', 'Cross-owner RPC ' + rpc)
    const result = await anon.rpc(rpc, args)
    assert.ok(result.error && !result.data, 'Anonymous RPC denied ' + rpc)
  }
  console.log(
    'Cross-account and anonymous access restrictions passed for all five new private tables and three functions.',
  )
} finally {
  try {
    if (a && owner) {
      // Generated records are identified by their test template, never by a user-wide date filter.
      if (cleanupA.recurring_transactions.length)
        valid(
          await a
            .from('transactions')
            .delete()
            .eq('user_id', owner)
            .in('recurring_id', cleanupA.recurring_transactions),
          'Clean generated occurrences',
        )
      for (const table of [
        'transactions',
        'transfers',
        'budgets',
        'recurring_transactions',
        'savings_goals',
        'accounts',
        'categories',
      ]) {
        if (cleanupA[table].length)
          valid(
            await a
              .from(table)
              .delete()
              .eq('user_id', owner)
              .in('id', cleanupA[table]),
            'Clean ' + table,
          )
      }
    }
    if (b && other && cleanupB.accounts.length)
      valid(
        await b
          .from('accounts')
          .delete()
          .eq('user_id', other)
          .in('id', cleanupB.accounts),
        'Clean other account',
      )
    console.log('Synthetic Milestone 6 records removed; demo data preserved.')
  } finally {
    await a?.auth.signOut({ scope: 'local' })
    await a?.auth.stopAutoRefresh()
    await b?.auth.signOut({ scope: 'local' })
    await server.close()
  }
}
