import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createServer } from 'vite'

const env = process.env
assert.ok(
  env.VITE_SUPABASE_URL &&
    env.VITE_SUPABASE_PUBLISHABLE_KEY &&
    env.TEST_USER_A_EMAIL &&
    env.TEST_USER_A_PASSWORD &&
    env.TEST_USER_B_EMAIL &&
    env.TEST_USER_B_PASSWORD,
  'Configure two dedicated local accounts in .env.test.local.',
)
assert.ok(
  ['127.0.0.1', 'localhost'].includes(new URL(env.VITE_SUPABASE_URL).hostname),
  'Dashboard tests are restricted to local Supabase.',
)

const server = await createServer({
  server: { middlewareMode: true, watch: null },
  appType: 'custom',
})
let client
let owner
const categoryIds = []
const transactionIds = []
const signal = new AbortController().signal
const marker = 'M4 test ' + randomUUID()
const range = { from: '2099-06-01', to: '2099-06-30' }
const max = BigInt(Number.MAX_SAFE_INTEGER)

async function signIn(email, password) {
  const result = await client.auth.signInWithPassword({ email, password })
  assert.ok(!result.error && result.data.user, 'Local authentication failed.')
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
  assert.ok(client, 'Use a local URL and public API key.')
  const dashboard = modules[1]
  const data = modules[2]
  owner = await signIn(env.TEST_USER_A_EMAIL, env.TEST_USER_A_PASSWORD)
  const before = await dashboard.loadDashboard(owner, range, signal)
  const broader = { from: null, to: '2099-06-30' }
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
    ['2099-05-31', 'income', 'NIO', '100.25'],
    ['2099-06-01', 'income', 'NIO', '90071992547409.91'],
    ['2099-06-02', 'income', 'NIO', '90071992547409.91'],
    ['2099-06-30', 'expense', 'NIO', '12.34'],
    ['2099-06-30', 'expense', 'USD', '45.67'],
    ['2099-07-01', 'income', 'USD', '99.99'],
  ]) {
    transactionIds.push(
      await data.saveTransaction(owner, {
        kind,
        currency,
        amount,
        category_id: kind === 'income' ? income : expense,
        transaction_date: date,
        description: marker,
      }),
    )
  }
  const after = await dashboard.loadDashboard(owner, range, signal)
  const nioBefore = summary(before, 'NIO')
  const nioAfter = summary(after, 'NIO')
  delta(nioBefore, nioAfter, 'income', max * 2n)
  delta(nioBefore, nioAfter, 'expenses', 1234n)
  delta(nioBefore, nioAfter, 'opening', 10025n)
  delta(nioBefore, nioAfter, 'balance', max * 2n + 10025n - 1234n)
  assert.equal(nioAfter.count - nioBefore.count, 3, 'NIO period count')
  const usdBefore = summary(before, 'USD')
  const usdAfter = summary(after, 'USD')
  delta(usdBefore, usdAfter, 'income', 0n)
  delta(usdBefore, usdAfter, 'expenses', 4567n)
  delta(usdBefore, usdAfter, 'balance', -4567n)
  assert.equal(usdAfter.count - usdBefore.count, 1, 'USD period count')
  assert.equal(after.granularity, 'day')
  assert.equal(
    after.categories.find((row) => row.id === expense && row.currency === 'NIO')
      ?.amount,
    '1234',
  )
  assert.equal(
    after.categories.find((row) => row.id === expense && row.currency === 'USD')
      ?.amount,
    '4567',
  )
  const june30 = after.timeline.find(
    (row) => row.currency === 'NIO' && row.date === '2099-06-30',
  )
  assert.equal(june30?.balance, nioAfter.balance, 'Timeline closing balance')
  assert.equal(
    after.recent.length,
    Math.min(5, nioAfter.count + usdAfter.count),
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
    summary(beforeAll, 'NIO'),
    summary(afterAll, 'NIO'),
    'income',
    max * 2n + 10025n,
  )
  delta(summary(beforeAll, 'USD'), summary(afterAll, 'USD'), 'income', 0n)
  const invalid = await client.rpc('dashboard_snapshot', {
    p_owner: owner,
    p_from: '2099-07-01',
    p_to: range.to,
  })
  assert.equal(invalid.error?.code, '22023', 'Invalid date range rejected')
  console.log(
    'Live dashboard exact totals, opening and closing balances, date boundaries, currency separation, categories and chart/recent data passed.',
  )

  await client.auth.signOut({ scope: 'local' })
  const anon = await client.rpc('dashboard_snapshot', {
    p_owner: owner,
    p_from: range.from,
    p_to: range.to,
  })
  assert.ok(anon.error && !anon.data, 'Anonymous dashboard request denied')
  const other = await signIn(env.TEST_USER_B_EMAIL, env.TEST_USER_B_PASSWORD)
  assert.notEqual(owner, other, 'Distinct test accounts required.')
  const denied = await client.rpc('dashboard_snapshot', {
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
    if (client && owner && categoryIds.length) {
      await client.auth.signOut({ scope: 'local' })
      await signIn(env.TEST_USER_A_EMAIL, env.TEST_USER_A_PASSWORD)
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
  } finally {
    await client?.auth.signOut({ scope: 'local' })
    await client?.auth.stopAutoRefresh()
    await server.close()
  }
}
