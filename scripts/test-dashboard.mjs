import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createServer } from 'vite'
import { assertIntegrationTarget } from './integration-target.mjs'

const env = process.env
assert.ok(
  env.VITE_SUPABASE_URL &&
    env.VITE_SUPABASE_PUBLISHABLE_KEY &&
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
let client
let owner
const categoryIds = []
const transactionIds = []
const signal = new AbortController().signal
let accountIds = {}
const marker = 'M4 test ' + randomUUID()
const range = { from: '1900-06-01', to: '1900-06-30' }
const max = BigInt(Number.MAX_SAFE_INTEGER)

async function signIn(email, password) {
  const result = await client.auth.signInWithPassword({ email, password })
  assert.ok(
    !result.error && result.data.user,
    'Test account authentication failed.',
  )
  return result.data.user.id
}
function summary(snapshot, currency) {
  const row = snapshot.summaries.find((item) => item.currency === currency)
  assert.ok(row, 'Missing currency summary.')
  return row
}
function delta(before, after, field, expected) {
  assert.ok(
    BigInt(after[field]) - BigInt(before[field]) === expected,
    `Unexpected exact ${field} delta.`,
  )
}
try {
  const modules = await Promise.all([
    server.ssrLoadModule('/src/lib/supabase.ts'),
    server.ssrLoadModule('/src/features/dashboard/dashboard-data.ts'),
    server.ssrLoadModule('/src/features/transactions/transaction-data.ts'),
  ])
  client = modules[0].supabase
  assert.ok(client, 'Use a valid Supabase URL and public API key.')
  const dashboard = modules[1]
  const data = modules[2]
  owner = await signIn(env.TEST_USER_A_EMAIL, env.TEST_USER_A_PASSWORD)
  const accountResult = await client
    .from('accounts')
    .insert(
      ['NIO', 'USD'].map((currency) => ({
        name: marker + ' ' + currency,
        kind: 'cash',
        currency,
        opening_balance_minor: 0,
      })),
    )
    .select('id,currency')
  assert.ok(
    !accountResult.error && accountResult.data.length === 2,
    'Create test accounts',
  )
  accountIds = Object.fromEntries(
    accountResult.data.map((row) => [row.currency, row.id]),
  )
  const before = await dashboard.loadDashboard(owner, range, signal)
  const broader = { from: null, to: '1900-06-30' }
  const beforeAll = await dashboard.loadDashboard(owner, broader, signal)
  const income = await data.saveCategory(owner, {
    name: marker + ' income',
    kind: 'income',
  })
  categoryIds.push(income)
  const expense = await data.saveCategory(owner, {
    name: marker + ' expense',
    kind: 'expense',
  })
  categoryIds.push(expense)

  for (const [date, kind, currency, amount] of [
    ['1900-05-31', 'income', 'NIO', '100.25'],
    ['1900-06-01', 'income', 'NIO', '90071992547409.91'],
    ['1900-06-02', 'income', 'NIO', '90071992547409.91'],
    ['1900-06-30', 'expense', 'NIO', '12.34'],
    ['1900-06-30', 'expense', 'USD', '45.67'],
    ['1900-07-01', 'income', 'USD', '99.99'],
  ]) {
    transactionIds.push(
      await data.saveTransaction(owner, {
        kind,
        currency,
        account_id: accountIds[currency],
        amount,
        exchange_rate: '40.0000',
        category_id: kind === 'income' ? income : expense,
        transaction_date: date,
        description: marker,
      }),
    )
  }
  const after = await dashboard.loadDashboard(owner, range, signal)
  const currency = before.summaries[0].currency
  const beforeTotal = summary(before, currency)
  const afterTotal = summary(after, currency)
  const incomeAmount = currency === 'USD' ? 2n * ((max + 20n) / 40n) : max * 2n
  const expenseAmount = currency === 'USD' ? 4598n : 183914n
  const openingAmount = currency === 'USD' ? 251n : 10025n
  delta(beforeTotal, afterTotal, 'income', incomeAmount)
  delta(beforeTotal, afterTotal, 'expenses', expenseAmount)
  delta(beforeTotal, afterTotal, 'opening', openingAmount)
  delta(
    beforeTotal,
    afterTotal,
    'balance',
    incomeAmount + openingAmount - expenseAmount,
  )
  assert.equal(afterTotal.count - beforeTotal.count, 4)
  assert.equal(after.summaries.length, 1)
  assert.equal(after.granularity, 'day')
  assert.equal(
    after.categories.find((row) => row.id === expense)?.amount,
    expenseAmount.toString(),
  )
  const june30 = after.timeline.find(
    (row) => row.currency === currency && row.date === '1900-06-30',
  )
  assert.equal(june30?.balance, afterTotal.balance, 'Timeline closing balance')
  assert.equal(
    after.recent.length,
    Math.min(5, afterTotal.count),
    'Recent limit',
  )
  assert.ok(
    after.recent.every(
      (row, index) => index === 0 || after.recent[index - 1].date >= row.date,
    ),
    'Recent transaction order',
  )
  assert.ok(
    after.recent.every((row) => row.date >= range.from && row.date <= range.to),
    'Recent date filter',
  )
  assert.ok(
    !after.recent.some(
      (row) => row.id === transactionIds[0] || row.id === transactionIds[5],
    ),
    'Out-of-period records excluded',
  )
  const afterAll = await dashboard.loadDashboard(owner, broader, signal)
  delta(
    summary(beforeAll, currency),
    summary(afterAll, currency),
    'income',
    incomeAmount + openingAmount,
  )
  const invalid = await client.rpc('consolidated_dashboard_snapshot', {
    p_owner: owner,
    p_from: '1900-07-01',
    p_to: range.to,
  })
  assert.equal(invalid.error?.code, '22023', 'Invalid date range rejected')
  console.log(
    'Live dashboard exact totals, opening and closing balances, date boundaries, currency consolidation, categories and chart/recent data passed.',
  )

  await client.auth.signOut({ scope: 'local' })
  const anon = await client.rpc('consolidated_dashboard_snapshot', {
    p_owner: owner,
    p_from: range.from,
    p_to: range.to,
  })
  assert.ok(anon.error && !anon.data, 'Anonymous dashboard request denied')
  const other = await signIn(env.TEST_USER_B_EMAIL, env.TEST_USER_B_PASSWORD)
  assert.notEqual(owner, other, 'Distinct test accounts required.')
  const denied = await client.rpc('consolidated_dashboard_snapshot', {
    p_owner: owner,
    p_from: range.from,
    p_to: range.to,
  })
  assert.equal(
    denied.error?.code,
    '42501',
    'Cross-owner dashboard request denied',
  )
  const own = await dashboard.loadDashboard(other, range, signal)
  assert.ok(
    own.categories.every((row) => !categoryIds.includes(row.id)),
    'Other account cannot see test category',
  )
  assert.ok(
    own.recent.every((row) => !transactionIds.includes(row.id)),
    'Other account cannot see test transactions',
  )
  console.log('Anonymous and cross-account dashboard API isolation passed.')
} finally {
  try {
    if (
      client &&
      owner &&
      (Object.keys(accountIds).length || categoryIds.length)
    ) {
      await client.auth.signOut({ scope: 'local' })
      await signIn(env.TEST_USER_A_EMAIL, env.TEST_USER_A_PASSWORD)
      if (categoryIds.length) {
        const transactions = await client
          .from('transactions')
          .delete()
          .eq('user_id', owner)
          .in('category_id', categoryIds)
        const categories = await client
          .from('categories')
          .delete()
          .eq('user_id', owner)
          .in('id', categoryIds)
        assert.ok(
          !transactions.error && !categories.error,
          'Dashboard test record cleanup failed.',
        )
        console.log(
          'Synthetic verification records removed; demo data preserved.',
        )
      }
      if (Object.keys(accountIds).length) {
        const deleted = await client
          .from('accounts')
          .delete()
          .eq('user_id', owner)
          .in('id', Object.values(accountIds))
        assert.ok(!deleted.error, 'Test account cleanup failed.')
      }
    }
  } finally {
    await client?.auth.signOut({ scope: 'local' })
    await client?.auth.stopAutoRefresh()
    await server.close()
  }
}
