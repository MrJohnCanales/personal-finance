import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createServer } from 'vite'
import { assertIntegrationTarget } from './integration-target.mjs'

const {
  VITE_SUPABASE_URL: url,
  VITE_SUPABASE_PUBLISHABLE_KEY: key,
  TEST_USER_A_EMAIL,
  TEST_USER_A_PASSWORD,
  TEST_USER_B_EMAIL,
  TEST_USER_B_PASSWORD,
} = process.env

assert.ok(
  url &&
    key &&
    TEST_USER_A_EMAIL &&
    TEST_USER_A_PASSWORD &&
    TEST_USER_B_EMAIL &&
    TEST_USER_B_PASSWORD,
  'Configure two dedicated integration test accounts.',
)
assertIntegrationTarget()

const server = await createServer({
  server: { middlewareMode: true, watch: null },
  appType: 'custom',
})
const marker = 'M3 test ' + randomUUID()
const signal = new AbortController().signal
let accountIds = {}
let client
let owner
let categoryId

async function signIn(email, password) {
  const result = await client.auth.signInWithPassword({ email, password })
  assert.ok(!result.error && result.data.user, 'Local authentication failed.')
  return result.data.user.id
}

try {
  const domain = await server.ssrLoadModule(
    '/src/features/transactions/transaction-domain.ts',
  )
  const data = await server.ssrLoadModule(
    '/src/features/transactions/transaction-data.ts',
  )
  const module = await server.ssrLoadModule('/src/lib/supabase.ts')
  client = module.supabase
  assert.ok(client, 'Use a valid Supabase URL and public API key.')

  owner = await signIn(TEST_USER_A_EMAIL, TEST_USER_A_PASSWORD)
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
  categoryId = await data.saveCategory(owner, { name: marker, kind: 'expense' })
  let categoryUndo
  await data.saveCategory(
    owner,
    { name: marker + ' renamed', kind: 'expense' },
    categoryId,
    (operation) => {
      categoryUndo = operation
    },
  )
  assert.ok(
    (await data.listCategories(owner, signal)).some(
      (category) =>
        category.id === categoryId && category.name === marker + ' renamed',
    ),
    'Category rename failed.',
  )
  assert.ok(categoryUndo, 'Category edit offers undo')
  await categoryUndo.run()
  assert.equal(
    (await data.listCategories(owner, signal)).find(
      (category) => category.id === categoryId,
    )?.name,
    marker,
    'Undo restores the original category name',
  )
  await data.saveCategory(
    owner,
    { name: marker + ' renamed', kind: 'expense' },
    categoryId,
  )

  const base = {
    kind: 'expense',
    category_id: categoryId,
    amount: '1.01',
    currency: 'NIO',
    description: marker + ' literal [a]*%',
    transaction_date: '2026-12-15',
    exchange_rate: '36.1234',
  }
  const nioExpense = await data.saveTransaction(owner, {
    ...base,
    amount: '36.50',
    currency: 'NIO',
    account_id: accountIds.USD,
    exchange_rate: '36.50',
  })
  const usdExpense = await data.saveTransaction(owner, {
    ...base,
    amount: '1.00',
    currency: 'USD',
    account_id: accountIds.NIO,
    exchange_rate: '36.50',
  })
  const crossCurrency = await client
    .from('transactions')
    .select('id,currency,amount_minor,account_currency,exchange_rate')
    .in('id', [nioExpense, usdExpense])
  assert.ok(!crossCurrency.error)
  assert.deepEqual(
    crossCurrency.data.find((row) => row.id === nioExpense),
    {
      id: nioExpense,
      currency: 'NIO',
      amount_minor: 3650,
      account_currency: 'USD',
      exchange_rate: 365000,
    },
  )
  assert.deepEqual(
    crossCurrency.data.find((row) => row.id === usdExpense),
    {
      id: usdExpense,
      currency: 'USD',
      amount_minor: 100,
      account_currency: 'NIO',
      exchange_rate: 365000,
    },
  )
  const balances = await client.rpc('account_balances', {
    p_owner: owner,
    p_to: base.transaction_date,
  })
  assert.ok(!balances.error)
  assert.equal(
    balances.data.find((row) => row.id === accountIds.USD).balance,
    '-100',
  )
  assert.equal(
    balances.data.find((row) => row.id === accountIds.NIO).balance,
    '-3650',
  )
  await data.deleteTransaction(owner, nioExpense)
  await data.deleteTransaction(owner, usdExpense)
  for (let index = 0; index < 22; index++) {
    await data.saveTransaction(owner, {
      ...base,
      amount: index === 0 ? '90071992547409.91' : String(index) + '.01',
      currency: index % 2 ? 'USD' : 'NIO',
      account_id: accountIds[index % 2 ? 'USD' : 'NIO'],
    })
  }
  const filters = {
    ...domain.defaultFilters,
    search: base.description,
    category: categoryId,
    kind: 'expense',
    from: '2026-12-01',
    to: '2026-12-31',
    sort: 'highest',
  }
  const first = await data.listTransactions(owner, filters, 0, signal)
  const second = await data.listTransactions(owner, filters, 1, signal)
  assert.equal(first.count, 22, 'Filtered count')
  assert.equal(first.rows.length, 20, 'First page')
  assert.equal(second.rows.length, 2, 'Second page')
  assert.equal(
    new Set([...first.rows, ...second.rows].map((row) => row.id)).size,
    22,
    'Stable pagination',
  )
  assert.equal(
    first.rows[0].amount_minor,
    Number.MAX_SAFE_INTEGER,
    'Exact maximum amount round trip',
  )
  const usd = await data.listTransactions(
    owner,
    { ...filters, currency: 'USD' },
    0,
    signal,
  )
  assert.equal(usd.count, 11, 'USD filter')
  assert.ok(
    usd.rows.every((row) => row.currency === 'USD'),
    'Currency isolation',
  )
  await assert.rejects(
    data.deleteCategory(owner, categoryId),
    /category is in use/,
  )
  await assert.rejects(
    data.saveCategory(
      owner,
      { name: marker + ' renamed', kind: 'income' },
      categoryId,
    ),
    /category is in use/,
  )

  const transactionId = first.rows[0].id
  let transactionUndo
  const editedValues = {
    ...base,
    amount: '25.19',
    currency: 'USD',
    account_id: accountIds.USD,
    exchange_rate: '37.1234',
    description: marker + ' edited',
    transaction_date: '2026-12-16',
  }
  await data.saveTransaction(
    owner,
    editedValues,
    transactionId,
    undefined,
    (operation) => {
      transactionUndo = operation
    },
  )
  const edited = await data.listTransactions(
    owner,
    { ...domain.defaultFilters, search: marker + ' edited' },
    0,
    signal,
  )
  assert.equal(edited.rows[0]?.amount_minor, 2519, 'Edited amount')
  assert.ok(transactionUndo, 'Transaction edit offers undo')
  await transactionUndo.run()
  const restored = (
    await data.listTransactions(owner, filters, 0, signal)
  ).rows.find((row) => row.id === transactionId)
  assert.notEqual(
    restored.undo_version,
    first.rows[0].undo_version,
    'Undo generates a fresh record version',
  )
  assert.deepEqual(
    { ...restored, undo_version: first.rows[0].undo_version },
    first.rows[0],
    'Undo restores exact transaction data, including the recorded rate and identity',
  )
  await assert.rejects(
    data.deleteTransaction(owner, transactionId, edited.rows[0]),
    /unavailable/,
  )
  await data.saveTransaction(
    owner,
    editedValues,
    transactionId,
    undefined,
    (operation) => {
      transactionUndo = operation
    },
  )
  await data.saveTransaction(
    owner,
    { ...editedValues, amount: '26.01' },
    transactionId,
  )
  await assert.rejects(transactionUndo.run(), /changed after saving/)
  const changed = await data.listTransactions(
    owner,
    { ...domain.defaultFilters, search: marker + ' edited' },
    0,
    signal,
  )
  assert.equal(
    changed.rows[0].amount_minor,
    2601,
    'Stale undo preserves later edits',
  )
  await data.saveTransaction(owner, editedValues, transactionId)
  await assert.rejects(transactionUndo.run(), /changed after saving/)
  const latest = await data.listTransactions(
    owner,
    { ...domain.defaultFilters, search: marker + ' edited' },
    0,
    signal,
  )
  assert.equal(
    latest.rows[0].amount_minor,
    2519,
    'Even matching visible values cannot revive a stale undo',
  )
  await data.deleteTransaction(owner, transactionId, latest.rows[0])
  const afterDelete = await data.listTransactions(
    owner,
    { ...domain.defaultFilters, search: marker + ' edited' },
    0,
    signal,
  )
  assert.equal(afterDelete.count, 0, 'Deleted transaction')
  console.log(
    'Exact undo, stale undo protection and conditional deletion checks passed.',
  )
  console.log(
    'Live transaction and category CRUD, literal search, filters, pagination and exact amount checks passed.',
  )

  let crossUndo
  await data.saveCategory(
    owner,
    { name: marker + ' cross', kind: 'expense' },
    categoryId,
    (operation) => {
      crossUndo = operation
    },
  )
  assert.ok(crossUndo, 'Cross-account undo test has a current version')

  await client.auth.signOut({ scope: 'local' })
  const other = await signIn(TEST_USER_B_EMAIL, TEST_USER_B_PASSWORD)
  assert.notEqual(owner, other, 'Use different accounts.')
  assert.equal(
    (await data.listCategories(owner, signal)).length,
    0,
    'Cross-owner categories',
  )
  assert.equal(
    (await data.listTransactions(owner, filters, 0, signal)).count,
    0,
    'Cross-owner transactions',
  )
  await assert.rejects(
    data.saveCategory(owner, { name: marker, kind: 'expense' }),
  )
  await assert.rejects(data.deleteTransaction(owner, second.rows[0].id))
  await assert.rejects(crossUndo.run(), /changed after saving|unavailable/)
  console.log('Live feature data access rejects cross-account operations.')
} finally {
  try {
    if (client && owner && (Object.keys(accountIds).length || categoryId)) {
      await client.auth.signOut({ scope: 'local' })
      await signIn(TEST_USER_A_EMAIL, TEST_USER_A_PASSWORD)
      if (categoryId) {
        const transactions = await client
          .from('transactions')
          .delete()
          .eq('user_id', owner)
          .eq('category_id', categoryId)
        const category = await client
          .from('categories')
          .delete()
          .eq('user_id', owner)
          .eq('id', categoryId)
        assert.ok(
          !transactions.error && !category.error,
          'Synthetic record cleanup failed.',
        )
        console.log('Synthetic records removed.')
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
