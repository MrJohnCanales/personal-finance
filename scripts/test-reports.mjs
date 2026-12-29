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
const categoryIds = []
const signal = new AbortController().signal
let accountIds = {}
let client
let owner

async function signIn(email, password) {
  const result = await client.auth.signInWithPassword({ email, password })
  assert.ok(
    !result.error && result.data.user,
    'Test account authentication failed.',
  )
  return result.data.user.id
}

function delta(before, after, field, expected) {
  assert.ok(
    BigInt(after[field]) - BigInt(before[field]) === expected,
    `Unexpected exact ${field} delta.`,
  )
}

try {
  const [supabaseModule, reportModule, dashboardModule, transactionModule] =
    await Promise.all([
      server.ssrLoadModule('/src/lib/supabase.ts'),
      server.ssrLoadModule('/src/features/reports/report-data.ts'),
      server.ssrLoadModule('/src/features/dashboard/dashboard-data.ts'),
      server.ssrLoadModule('/src/features/transactions/transaction-data.ts'),
    ])
  client = supabaseModule.supabase
  assert.ok(client, 'Use a valid Supabase URL and public API key.')
  owner = await signIn(env.TEST_USER_A_EMAIL, env.TEST_USER_A_PASSWORD)
  const selection = {
    range: { from: '1900-06-01', to: '1900-06-30' },
    period: 'custom',
    currency: 'NIO',
    granularity: 'month',
  }
  const before = await reportModule.loadReport(owner, selection, signal)
  const usdSelection = { ...selection, currency: 'USD' }
  const usdBefore = await reportModule.loadReport(owner, usdSelection, signal)
  const marker = 'M5 test ' + randomUUID()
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
  const income = await transactionModule.saveCategory(owner, {
    name: marker + ' income',
    kind: 'income',
  })
  categoryIds.push(income)
  const expense = await transactionModule.saveCategory(owner, {
    name: marker + ' expense',
    kind: 'expense',
  })
  categoryIds.push(expense)
  const max = BigInt(Number.MAX_SAFE_INTEGER)
  for (const [date, kind, currency, amount] of [
    ['1900-05-01', 'income', 'NIO', '90.12'],
    ['1900-05-31', 'income', 'NIO', '125.25'],
    ['1900-06-01', 'income', 'NIO', '90071992547409.91'],
    ['1900-06-02', 'income', 'NIO', '90071992547409.91'],
    ['1900-06-30', 'expense', 'NIO', '12.34'],
    ['1900-06-30', 'expense', 'USD', '45.67'],
    ['1900-07-01', 'income', 'NIO', '99.99'],
  ]) {
    await transactionModule.saveTransaction(owner, {
      kind,
      currency,
      account_id: accountIds[currency],
      amount,
      exchange_rate: '40.0000',
      transaction_date: date,
      category_id: kind === 'income' ? income : expense,
      description: marker,
    })
  }

  const report = await reportModule.loadReport(owner, selection, signal)
  delta(before.current, report.current, 'income', max * 2n)
  delta(before.current, report.current, 'expenses', 183914n)
  delta(before.current, report.current, 'net', max * 2n - 183914n)
  assert.equal(
    report.current.count - before.current.count,
    4,
    'Current report count',
  )
  assert.ok(before.previous && report.previous, 'Previous report expected')
  delta(before.previous, report.previous, 'income', 12525n)
  delta(before.previous, report.previous, 'expenses', 0n)
  assert.equal(
    report.previous.count - before.previous.count,
    1,
    'Previous report count',
  )
  assert.equal(
    report.categories.find((row) => row.id === income)?.amount,
    (max * 2n).toString(),
    'Income category total',
  )
  assert.equal(
    report.categories.find((row) => row.id === expense)?.amount,
    '183914',
    'Expense category total',
  )
  const month = report.trend.find((row) => row.date === '1900-06-01')
  assert.ok(
    month && month.net === report.current.net,
    'Monthly trend matches current totals.',
  )
  const yearly = await reportModule.loadReport(
    owner,
    { ...selection, granularity: 'year' },
    signal,
  )
  assert.equal(
    yearly.trend.find((row) => row.date === '1900-01-01')?.net,
    report.current.net,
    'Yearly trend matches current totals.',
  )
  const usdReport = await reportModule.loadReport(owner, usdSelection, signal)
  delta(
    usdBefore.current,
    usdReport.current,
    'income',
    2n * ((max + 20n) / 40n),
  )
  delta(usdBefore.current, usdReport.current, 'expenses', 4598n)
  delta(
    usdBefore.current,
    usdReport.current,
    'net',
    2n * ((max + 20n) / 40n) - 4598n,
  )
  assert.equal(
    usdReport.categories.find((row) => row.id === expense)?.amount,
    '4598',
    'USD category total',
  )

  const dashboard = await dashboardModule.loadDashboard(
    owner,
    selection.range,
    signal,
  )
  for (const currentReport of [report, usdReport].filter(
    (item) => item.currency === dashboard.summaries[0].currency,
  )) {
    const totals = dashboard.summaries.find(
      (row) => row.currency === currentReport.currency,
    )
    assert.ok(totals, 'Dashboard currency present.')
    assert.equal(
      currentReport.current.income,
      totals.income,
      'Dashboard income consistency',
    )
    assert.equal(
      currentReport.current.expenses,
      totals.expenses,
      'Dashboard expense consistency',
    )
    assert.equal(
      currentReport.current.net,
      (BigInt(totals.balance) - BigInt(totals.opening)).toString(),
      'Dashboard period balance consistency',
    )
  }
  const all = await reportModule.loadReport(
    owner,
    {
      ...selection,
      period: 'all-time',
      range: { from: null, to: selection.range.to },
    },
    signal,
  )
  assert.equal(all.previous, null, 'All-time report has no comparison')
  const invalid = await client.rpc('consolidated_report_snapshot', {
    p_owner: owner,
    p_currency: 'NIO',
    p_from: selection.range.from,
    p_to: selection.range.to,
    p_previous_from: selection.range.from,
    p_previous_to: selection.range.to,
    p_granularity: 'month',
  })
  assert.equal(invalid.error?.code, '22023', 'Overlapping comparison rejected')
  console.log(
    'Live reports exact totals, date boundaries, compared periods, currencies, category and trend totals, and dashboard consistency passed.',
  )

  const args = {
    p_owner: owner,
    p_currency: 'NIO',
    p_from: selection.range.from,
    p_to: selection.range.to,
    p_previous_from: null,
    p_previous_to: null,
    p_granularity: 'month',
  }
  await client.auth.signOut({ scope: 'local' })
  const anon = await client.rpc('consolidated_report_snapshot', args)
  assert.ok(anon.error && !anon.data, 'Unauthenticated report rejected.')
  const other = await signIn(env.TEST_USER_B_EMAIL, env.TEST_USER_B_PASSWORD)
  assert.notEqual(owner, other, 'Distinct test accounts required.')
  const preferencesDenied = await client.rpc('save_currency_preferences', {
    p_owner: owner,
    p_currency: 'USD',
    p_rate: 400000,
  })
  assert.equal(
    preferencesDenied.error?.code,
    '42501',
    'Cross-owner currency preferences rejected',
  )
  const denied = await client.rpc('consolidated_report_snapshot', args)
  assert.equal(
    denied.error?.code,
    '42501',
    'Cross-account report request rejected.',
  )
  const otherReport = await reportModule.loadReport(other, selection, signal)
  assert.ok(
    otherReport.categories.every((row) => !categoryIds.includes(row.id)),
    'Other user cannot read test report categories.',
  )
  console.log(
    'Unauthenticated and cross-account report access restrictions passed.',
  )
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
          'Report test cleanup failed.',
        )
        console.log(
          'Synthetic report verification records removed; demo data preserved.',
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
