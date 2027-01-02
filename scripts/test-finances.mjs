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
  savings_movements: [],
  transactions: [],
  categories: [],
}
const cleanupB = { accounts: [], savings_goals: [] }
const savingsExpenses = []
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
  const [clientModule, finance, transactions, savingsReporting] =
    await Promise.all([
      server.ssrLoadModule('/src/lib/supabase.ts'),
      server.ssrLoadModule('/src/features/finances/finance-data.ts'),
      server.ssrLoadModule('/src/features/transactions/transaction-data.ts'),
      server.ssrLoadModule('/src/features/finances/savings-period-data.ts'),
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
  reject(
    await a.from('transactions').insert({
      category_id: expense,
      kind: 'expense',
      amount_minor: 100,
      currency: 'NIO',
      transaction_date: day,
    }),
    '23514',
    'Reject new unassigned transaction',
  )
  reject(
    await a
      .from('transactions')
      .update({ account_id: null })
      .eq('id', assigned),
    '23514',
    'Reject removing an assigned account',
  )
  reject(
    await a.from('recurring_transactions').insert({
      category_id: expense,
      kind: 'expense',
      amount_minor: 100,
      currency: 'NIO',
      frequency: 'monthly',
      next_due_date: day,
      anchor_day: 1,
    }),
    '23514',
    'Reject new unassigned recurring template',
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
  const convertedAssignment = valid(
    await a
      .from('transactions')
      .update({ account_id: usd })
      .eq('id', assigned)
      .select('currency, amount_minor, account_currency, exchange_rate')
      .single(),
    'Cross-currency transaction assignment',
  )
  assert.equal(convertedAssignment.currency, 'NIO')
  assert.equal(convertedAssignment.amount_minor, 302)
  assert.equal(convertedAssignment.account_currency, 'USD')
  assert.ok(
    convertedAssignment.exchange_rate > 0,
    'Recorded default exchange rate',
  )
  valid(
    await a
      .from('transactions')
      .update({ account_id: cash })
      .eq('id', assigned),
    'Restore original assignment',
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
  let budgetUndo
  await finance.saveBudget(
    owner,
    { category_id: expense, currency: 'NIO', month, amount: '10.00' },
    budget,
    (operation) => {
      budgetUndo = operation
    },
  )
  assert.ok(budgetUndo, 'Budget edit offers undo')
  await budgetUndo.run()
  assert.equal(
    (await finance.listFinance(owner, 'budgets', signal)).find(
      (row) => row.id === budget,
    )?.limit_minor,
    500,
    'Undo restores the exact previous budget limit',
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
      target_date: '',
    }),
  )
  await finance.saveGoal(
    owner,
    {
      name: marker + ' goal',
      currency: 'USD',
      target: '100.00',
      target_date: date,
    },
    goal,
  )
  const goals = await finance.listFinance(owner, 'savings_goals', signal)
  assert.equal(
    goals.find((row) => row.id === goal)?.saved_minor,
    0,
    'New goals start with no historical manual savings',
  )
  reject(
    await a.from('savings_goals').update({ saved_minor: 1050 }).eq('id', goal),
    '23514',
    'Direct manual goal progress changes are rejected',
  )
  reject(
    await a.from('savings_goals').insert({
      name: marker + ' invalid goal',
      currency: 'USD',
      target_minor: 10000,
      saved_minor: 100,
    }),
    '23514',
    'New goals cannot create synthetic saved funds',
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

  // Use isolated accounts and a historical month for savings accounting checks.
  const savingsDate = '1901-02-15'
  const createSavingsAccount = async (name, opening = '0') =>
    track(
      'accounts',
      await finance.saveAccount(owner, {
        name: marker + ' ' + name,
        kind: 'bank',
        currency: 'USD',
        opening,
      }),
    )
  const checking = await createSavingsAccount('checking')
  const reserve = await createSavingsAccount('reserve')
  const race = await createSavingsAccount('concurrent', '100')
  const reportArgs = {
    p_owner: owner,
    p_currency: 'USD',
    p_from: '1901-02-01',
    p_to: '1901-02-28',
    p_previous_from: null,
    p_previous_to: null,
    p_granularity: 'month',
  }
  const reportBefore = valid(
    await a.rpc('consolidated_report_snapshot', reportArgs),
    'Savings report baseline',
  ).current
  const savingsSelection = {
    range: { from: '1901-02-01', to: '1901-02-28' },
    previous: { from: '1901-01-01', to: '1901-01-31' },
    granularity: 'month',
  }
  const savingsBefore = await savingsReporting.loadSavingsPeriod(
    owner,
    savingsSelection,
    signal,
  )
  function periodDelta(after, before, currency, expected, period = 'current') {
    const next = after[period].find((row) => row.currency === currency)
    const prior = before[period].find((row) => row.currency === currency)
    assert.ok(next && prior, 'Expected native-currency savings rows')
    for (const [key, delta] of Object.entries(expected)) {
      assert.equal(
        BigInt(next[key]) - BigInt(prior[key]),
        BigInt(delta),
        currency + ' ' + period + ' ' + key,
      )
    }
  }
  const salary = track(
    'transactions',
    await transactions.saveTransaction(owner, {
      kind: 'income',
      category_id: income,
      account_id: checking,
      currency: 'USD',
      amount: '1000',
      transaction_date: savingsDate,
      description: marker,
      exchange_rate: '40',
    }),
  )
  const movement = {
    kind: 'contribution',
    from_account_id: checking,
    to_account_id: checking,
    goal_id: '',
    currency: 'USD',
    amount: '300',
    movement_date: savingsDate,
    description: marker,
  }
  const contribution = track(
    'savings_movements',
    await finance.saveSavingsMovement(owner, movement),
  )
  async function assertBalance(
    id,
    balance,
    available,
    reserved,
    through = savingsDate,
  ) {
    const rows = await finance.loadBalances(owner, through, signal)
    assert.deepEqual(
      rows.find((row) => row.id === id),
      { id, balance, available, reserved },
      'Exact account allocation',
    )
  }
  await assertBalance(checking, '100000', '70000', '30000')
  periodDelta(
    await savingsReporting.loadSavingsPeriod(owner, savingsSelection, signal),
    savingsBefore,
    'USD',
    {
      saved: 30000,
      withdrawn: 0,
      spent: 0,
      net: 30000,
      reserved: 30000,
      available: 70000,
      total: 100000,
    },
  )
  const savedReport = valid(
    await a.rpc('consolidated_report_snapshot', reportArgs),
    'Report after contribution',
  ).current
  assert.equal(
    BigInt(savedReport.income) - BigInt(reportBefore.income),
    100000n,
  )
  assert.equal(savedReport.expenses, reportBefore.expenses)

  const payment = {
    kind: 'expense',
    category_id: expense,
    account_id: checking,
    currency: 'USD',
    amount: '100',
    transaction_date: savingsDate,
    goal_id: '',
    description: marker,
    exchange_rate: '40',
  }
  const ordinaryPayment = { ...payment }
  delete ordinaryPayment.goal_id
  const paid = track(
    'transactions',
    await finance.saveSavingsExpense(owner, payment),
  )
  savingsExpenses.push(paid)
  await assertBalance(checking, '90000', '70000', '20000')
  periodDelta(
    await savingsReporting.loadSavingsPeriod(owner, savingsSelection, signal),
    savingsBefore,
    'USD',
    {
      saved: 30000,
      withdrawn: 0,
      spent: 10000,
      net: 20000,
      reserved: 20000,
      available: 70000,
      total: 90000,
    },
  )
  const recordedExpense = valid(
    await a.from('transactions').select('*').eq('id', paid).single(),
    'Savings expense',
  )
  assert.equal(recordedExpense.from_savings, true)
  assert.equal(recordedExpense.amount_minor, 10000)
  const savingsReport = valid(
    await a.rpc('consolidated_report_snapshot', reportArgs),
    'Report after savings purchase',
  ).current
  assert.equal(
    BigInt(savingsReport.income) - BigInt(reportBefore.income),
    100000n,
  )
  assert.equal(
    BigInt(savingsReport.expenses) - BigInt(reportBefore.expenses),
    10000n,
  )
  const savingsBudget = track(
    'budgets',
    await finance.saveBudget(owner, {
      category_id: expense,
      currency: 'USD',
      month: '1901-02',
      amount: '200',
    }),
  )
  assert.equal(
    (await finance.loadSpending(owner, '1901-02', signal)).find(
      (row) => row.id === savingsBudget,
    )?.spent,
    '10000',
  )

  const goalContribution = {
    ...movement,
    to_account_id: reserve,
    goal_id: goal,
    amount: '100',
  }
  track(
    'savings_movements',
    await finance.saveSavingsMovement(owner, goalContribution),
  )
  await assertBalance(checking, '80000', '60000', '20000')
  await assertBalance(reserve, '10000', '0', '10000')
  assert.deepEqual(
    (await finance.loadSavingsSnapshot(owner, savingsDate, signal)).find(
      (row) => row.account_id === reserve && row.goal_id === goal,
    ),
    { account_id: reserve, goal_id: goal, reserved: '10000' },
    'Goal allocation is calculated from contributions',
  )
  const withdrawal = {
    ...goalContribution,
    kind: 'withdrawal',
    from_account_id: reserve,
    to_account_id: checking,
    amount: '20',
  }
  track(
    'savings_movements',
    await finance.saveSavingsMovement(owner, withdrawal),
  )
  track(
    'savings_movements',
    await finance.saveSavingsMovement(owner, {
      ...movement,
      kind: 'withdrawal',
      amount: '50',
    }),
  )
  await assertBalance(checking, '82000', '67000', '15000')
  await assertBalance(reserve, '8000', '0', '8000')
  const savingsAfterMoves = await savingsReporting.loadSavingsPeriod(
    owner,
    savingsSelection,
    signal,
  )
  periodDelta(savingsAfterMoves, savingsBefore, 'USD', {
    saved: 40000,
    withdrawn: 7000,
    spent: 10000,
    net: 23000,
    reserved: 23000,
    available: 67000,
    total: 90000,
  })
  periodDelta(savingsAfterMoves, savingsBefore, 'NIO', {
    saved: 0,
    withdrawn: 0,
    spent: 0,
    net: 0,
    reserved: 0,
    available: 0,
    total: 0,
  })
  assert.deepEqual(
    savingsAfterMoves.previous,
    savingsBefore.previous,
    'Later savings do not alter previous-period balances',
  )
  const afterWithdrawal = await finance.loadSavingsSnapshot(
    owner,
    savingsDate,
    signal,
  )
  assert.equal(
    afterWithdrawal.find(
      (row) => row.account_id === reserve && row.goal_id === goal,
    )?.reserved,
    '8000',
    'Withdrawals reduce goal progress',
  )
  assert.equal(
    afterWithdrawal.find(
      (row) => row.account_id === checking && row.goal_id === null,
    )?.reserved,
    '15000',
    'General savings are separate from goals',
  )
  assert.ok(
    !(await finance.loadSavingsSnapshot(owner, '1901-02-14', signal)).some(
      (row) => row.account_id === checking || row.account_id === reserve,
    ),
    'Historical savings snapshot excludes later movements',
  )
  await assertBalance(checking, '0', '0', '0', '1901-02-14')
  const reportAfterMovements = valid(
    await a.rpc('consolidated_report_snapshot', reportArgs),
    'Report after cross-account savings movements',
  ).current
  assert.deepEqual(
    reportAfterMovements,
    savingsReport,
    'Contributions and withdrawals never alter report totals',
  )

  await assert.rejects(
    finance.saveSavingsMovement(owner, {
      ...withdrawal,
      goal_id: '',
      amount: '1',
    }),
    /Insufficient reserved savings/,
  )
  await assert.rejects(
    finance.saveSavingsMovement(owner, { ...movement, amount: '671' }),
    /Insufficient available balance/,
  )
  await assert.rejects(
    finance.saveSavingsMovement(owner, {
      ...movement,
      movement_date: '1901-02-14',
      amount: '1',
    }),
    /Insufficient available balance/,
  )
  await assert.rejects(
    finance.saveSavingsExpense(owner, { ...payment, amount: '151' }),
    /Insufficient reserved savings/,
  )
  await assert.rejects(
    transactions.saveTransaction(owner, { ...ordinaryPayment, amount: '671' }),
    /Insufficient available balance/,
  )
  await assert.rejects(
    finance.saveTransfer(owner, {
      from_account_id: checking,
      to_account_id: reserve,
      currency: 'USD',
      amount: '671',
      transfer_date: savingsDate,
      description: marker,
    }),
    /Insufficient available balance/,
  )
  await assert.rejects(
    transactions.deleteTransaction(owner, salary),
    /Insufficient available balance/,
  )
  await assert.rejects(
    finance.deleteFinance(owner, 'savings_movements', contribution),
    /Insufficient reserved savings/,
  )
  await assert.rejects(
    finance.saveAccount(
      owner,
      {
        name: marker + ' checking',
        kind: 'bank',
        currency: 'USD',
        opening: '-700',
      },
      checking,
    ),
    /Insufficient available balance/,
  )
  await assert.rejects(
    transactions.saveTransaction(owner, {
      ...ordinaryPayment,
      amount: '671',
      transaction_date: '2099-01-01',
    }),
    /Insufficient available balance/,
  )

  const goalExpense = track(
    'transactions',
    await finance.saveSavingsExpense(owner, {
      ...payment,
      account_id: reserve,
      goal_id: goal,
      amount: '30',
    }),
  )
  savingsExpenses.push(goalExpense)
  await assertBalance(reserve, '5000', '0', '5000')
  assert.equal(
    (await finance.loadSavingsSnapshot(owner, savingsDate, signal)).find(
      (row) => row.account_id === reserve && row.goal_id === goal,
    )?.reserved,
    '5000',
    'Savings-funded expenses reduce goal progress',
  )
  assert.ok(
    (await finance.listSavingsExpenses(owner, signal)).some(
      (row) => row.id === goalExpense && row.savings_goal_id === goal,
    ),
    'Savings history includes goal-funded expenses',
  )
  assert.ok(
    !(await finance.listSavingsExpenses(owner, signal)).some(
      (row) => row.id === salary,
    ),
    'Savings expenses exclude income',
  )
  assert.equal(
    valid(
      await a
        .from('transactions')
        .select('savings_goal_id')
        .eq('id', goalExpense)
        .single(),
      'Goal-funded expense',
    ).savings_goal_id,
    goal,
  )
  await transactions.deleteTransaction(owner, goalExpense)
  await assertBalance(reserve, '8000', '0', '8000')
  assert.equal(
    (await finance.loadSavingsSnapshot(owner, savingsDate, signal)).find(
      (row) => row.account_id === reserve && row.goal_id === goal,
    )?.reserved,
    '8000',
    'Removing a savings expense restores goal progress',
  )

  await finance.saveSavingsMovement(
    owner,
    { ...movement, amount: '299.99' },
    contribution,
  )
  await assertBalance(checking, '82000', '67001', '14999')
  await finance.saveSavingsMovement(owner, movement, contribution)
  await transactions.saveTransaction(
    owner,
    { ...ordinaryPayment, amount: '99.99' },
    paid,
  )
  await assertBalance(checking, '82001', '67000', '15001')
  assert.equal(
    valid(
      await a
        .from('transactions')
        .select('from_savings')
        .eq('id', paid)
        .single(),
      'Edited savings expense',
    ).from_savings,
    true,
  )
  await finance.saveSavingsExpense(owner, payment, paid)
  await transactions.deleteTransaction(owner, paid)
  await assertBalance(checking, '92000', '67000', '25000')
  // Restore the purchase for the rest of the verification and cleanup.
  const restored = track(
    'transactions',
    await finance.saveSavingsExpense(owner, payment),
  )
  savingsExpenses.push(restored)

  const raceValues = {
    ...movement,
    from_account_id: race,
    to_account_id: race,
    amount: '80',
  }
  const raceAttempts = await Promise.allSettled([
    finance.saveSavingsMovement(owner, raceValues),
    finance.saveSavingsMovement(owner, raceValues),
  ])
  for (const attempt of raceAttempts) {
    if (attempt.status === 'fulfilled')
      track('savings_movements', attempt.value)
    else assert.match(String(attempt.reason), /Insufficient available balance/)
  }
  assert.equal(
    raceAttempts.filter((attempt) => attempt.status === 'fulfilled').length,
    1,
    'Concurrent contributions cannot reserve funds twice',
  )
  await assertBalance(race, '10000', '2000', '8000')
  const raceWithdrawals = await Promise.allSettled([
    finance.saveSavingsMovement(owner, {
      ...raceValues,
      kind: 'withdrawal',
      amount: '60',
    }),
    finance.saveSavingsMovement(owner, {
      ...raceValues,
      kind: 'withdrawal',
      amount: '60',
    }),
  ])
  for (const attempt of raceWithdrawals) {
    if (attempt.status === 'fulfilled')
      track('savings_movements', attempt.value)
    else assert.match(String(attempt.reason), /Insufficient reserved savings/)
  }
  assert.equal(
    raceWithdrawals.filter((attempt) => attempt.status === 'fulfilled').length,
    1,
    'Concurrent withdrawals cannot spend the same reserve',
  )
  await assertBalance(race, '10000', '8000', '2000')

  const mixedRace = await Promise.allSettled([
    finance.saveSavingsMovement(owner, { ...raceValues, amount: '70' }),
    transactions.saveTransaction(owner, {
      ...ordinaryPayment,
      account_id: race,
      amount: '70',
    }),
  ])
  if (mixedRace[0].status === 'fulfilled')
    track('savings_movements', mixedRace[0].value)
  else
    assert.match(String(mixedRace[0].reason), /Insufficient available balance/)
  if (mixedRace[1].status === 'fulfilled')
    track('transactions', mixedRace[1].value)
  else
    assert.match(String(mixedRace[1].reason), /Insufficient available balance/)
  assert.equal(
    mixedRace.filter((attempt) => attempt.status === 'fulfilled').length,
    1,
    'A normal expense and a contribution cannot use the same available funds',
  )
  if (mixedRace[0].status === 'fulfilled')
    await assertBalance(race, '10000', '1000', '9000')
  else await assertBalance(race, '3000', '1000', '2000')

  const largeAccount = await createSavingsAccount('exact aggregate')
  const beforeLargeSavings = await savingsReporting.loadSavingsPeriod(
    owner,
    savingsSelection,
    signal,
  )
  for (let index = 0; index < 2; index++) {
    track(
      'transactions',
      await transactions.saveTransaction(owner, {
        kind: 'income',
        category_id: income,
        account_id: largeAccount,
        currency: 'USD',
        amount: '90071992547409.91',
        transaction_date: savingsDate,
        description: marker,
        exchange_rate: '40',
      }),
    )
    track(
      'savings_movements',
      await finance.saveSavingsMovement(owner, {
        ...movement,
        from_account_id: largeAccount,
        to_account_id: largeAccount,
        amount: '90071992547409.91',
      }),
    )
  }
  await assertBalance(
    largeAccount,
    '18014398509481982',
    '0',
    '18014398509481982',
  )
  periodDelta(
    await savingsReporting.loadSavingsPeriod(owner, savingsSelection, signal),
    beforeLargeSavings,
    'USD',
    {
      saved: 18014398509481982n,
      net: 18014398509481982n,
      reserved: 18014398509481982n,
      total: 18014398509481982n,
      available: 0,
    },
  )

  // Carry existing reserves into a new period with savings-only activity, across currencies.
  const rollover = await createSavingsAccount('period rollover', '100')
  const localRollover = track(
    'accounts',
    await finance.saveAccount(owner, {
      name: marker + ' NIO rollover',
      kind: 'cash',
      currency: 'NIO',
      opening: '100',
    }),
  )
  const rolloverSelection = {
    range: { from: '1903-02-01', to: '1903-02-28' },
    previous: { from: '1903-01-01', to: '1903-01-31' },
    granularity: 'month',
  }
  const rolloverBefore = await savingsReporting.loadSavingsPeriod(
    owner,
    rolloverSelection,
    signal,
  )
  track(
    'savings_movements',
    await finance.saveSavingsMovement(owner, {
      ...movement,
      from_account_id: rollover,
      to_account_id: rollover,
      movement_date: '1903-01-31',
      amount: '30',
    }),
  )
  track(
    'savings_movements',
    await finance.saveSavingsMovement(owner, {
      ...movement,
      kind: 'withdrawal',
      from_account_id: rollover,
      to_account_id: rollover,
      movement_date: '1903-02-01',
      amount: '10',
    }),
  )
  track(
    'savings_movements',
    await finance.saveSavingsMovement(owner, {
      ...movement,
      currency: 'NIO',
      from_account_id: localRollover,
      to_account_id: localRollover,
      movement_date: '1903-02-28',
      amount: '25',
    }),
  )
  const rolloverAfter = await savingsReporting.loadSavingsPeriod(
    owner,
    rolloverSelection,
    signal,
  )
  periodDelta(rolloverAfter, rolloverBefore, 'USD', {
    saved: 0,
    withdrawn: 1000,
    spent: 0,
    net: -1000,
    opening_reserved: 3000,
    reserved: 2000,
    available: -2000,
    total: 0,
  })
  periodDelta(
    rolloverAfter,
    rolloverBefore,
    'USD',
    {
      saved: 3000,
      withdrawn: 0,
      net: 3000,
      opening_reserved: 0,
      reserved: 3000,
      available: -3000,
      total: 0,
    },
    'previous',
  )
  periodDelta(rolloverAfter, rolloverBefore, 'NIO', {
    saved: 2500,
    net: 2500,
    opening_reserved: 0,
    reserved: 2500,
    available: -2500,
    total: 0,
  })
  assert.equal(
    rolloverAfter.trend.find(
      (row) => row.currency === 'USD' && row.date === '1903-02-01',
    )?.net,
    '-1000',
    'Savings-only month includes withdrawals',
  )
  assert.equal(
    rolloverAfter.trend.find(
      (row) => row.currency === 'NIO' && row.date === '1903-02-01',
    )?.saved,
    '2500',
    'Savings trend retains account currencies',
  )
  const yearly = await savingsReporting.loadSavingsPeriod(
    owner,
    { ...rolloverSelection, granularity: 'year' },
    signal,
  )
  assert.equal(
    yearly.trend.find(
      (row) => row.currency === 'USD' && row.date === '1903-01-01',
    )?.net,
    '-1000',
    'Year grouping uses the selected dates',
  )
  track(
    'transfers',
    await finance.saveTransfer(owner, {
      from_account_id: rollover,
      to_account_id: checking,
      currency: 'USD',
      amount: '1',
      transfer_date: '1903-02-15',
      description: marker,
    }),
  )
  assert.deepEqual(
    await savingsReporting.loadSavingsPeriod(owner, rolloverSelection, signal),
    rolloverAfter,
    'Ordinary transfers do not change savings metrics or currency totals',
  )
  const allTime = await savingsReporting.loadSavingsPeriod(
    owner,
    {
      range: { from: null, to: '1903-02-28' },
      previous: null,
      granularity: null,
    },
    signal,
  )
  assert.equal(allTime.previous, null)
  assert.deepEqual(allTime.trend, [])
  assert.ok(
    allTime.current.every(
      (row) => row.opening_reserved === '0' && row.reserved === row.net,
    ),
    'All-time net savings equal closing reserved funds',
  )
  reject(
    await a.rpc('savings_period_snapshot', {
      p_owner: owner,
      p_from: '1903-02-02',
      p_to: '1903-02-01',
    }),
    '22023',
    'Invalid savings date range',
  )
  reject(
    await a.rpc('savings_period_snapshot', {
      p_owner: owner,
      p_from: '1903-02-01',
      p_to: '1903-02-28',
      p_previous_from: '1903-02-01',
      p_previous_to: '1903-02-01',
    }),
    '22023',
    'Overlapping savings comparison periods',
  )
  console.log(
    'Savings period totals, exact account balances, comparisons and monthly/yearly trends passed.',
  )

  const savingsRecord = valid(
    await a
      .from('savings_movements')
      .select('*')
      .eq('id', contribution)
      .single(),
    'Own savings movement',
  )
  const otherUsdAccount = valid(
    await b
      .from('accounts')
      .insert({
        name: marker + ' other USD',
        kind: 'bank',
        currency: 'USD',
        opening_balance_minor: 0,
      })
      .select('id')
      .single(),
    'Other owner USD account',
  ).id
  cleanupB.accounts.push(otherUsdAccount)
  reject(
    await a.from('savings_movements').insert({
      ...savingsRecord,
      id: randomUUID(),
      to_account_id: otherUsdAccount,
    }),
    '23503',
    'Cross-owner savings account',
  )
  reject(
    await a
      .from('savings_movements')
      .insert({ ...savingsRecord, id: randomUUID(), to_account_id: cash }),
    '23503',
    'Cross-currency savings account',
  )
  const otherGoal = valid(
    await b
      .from('savings_goals')
      .insert({
        name: marker + ' other goal',
        currency: 'USD',
        target_minor: 10000,
      })
      .select('id')
      .single(),
    'Other owner savings goal',
  ).id
  cleanupB.savings_goals.push(otherGoal)
  reject(
    await a
      .from('savings_movements')
      .insert({ ...savingsRecord, id: randomUUID(), goal_id: otherGoal }),
    '23503',
    'Cross-owner savings goal allocation',
  )
  reject(
    await a
      .from('transactions')
      .update({ savings_goal_id: otherGoal })
      .eq('id', restored),
    '23503',
    'Cross-owner savings expense goal',
  )
  reject(
    await a.from('savings_movements').insert({
      ...savingsRecord,
      id: randomUUID(),
      currency: 'NIO',
      from_account_id: cash,
      to_account_id: cash,
      goal_id: goal,
    }),
    '23503',
    'Cross-currency savings goal allocation',
  )
  reject(
    await a
      .from('transactions')
      .update({ from_savings: true })
      .eq('id', salary),
    '23514',
    'Income cannot use savings funding',
  )
  assert.ok(
    valid(
      await a
        .from('account_activity')
        .select('account_id')
        .eq('account_id', checking),
      'Own derived account activity',
    ).length > 0,
  )
  assert.deepEqual(
    valid(
      await b
        .from('account_activity')
        .select('account_id')
        .eq('account_id', checking),
      'Other user derived activity',
    ),
    [],
  )
  deny(
    await anon.from('account_activity').select('account_id'),
    'Anonymous derived activity',
  )
  console.log(
    'Reserved savings, exact balances, single-expense reporting, historical validation and concurrent allocation passed.',
  )

  for (const [table, id] of [
    ['accounts', cash],
    ['transfers', transfer],
    ['budgets', budget],
    ['recurring_transactions', rule],
    ['savings_goals', goal],
    ['savings_movements', contribution],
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
    ['savings_snapshot', { p_owner: owner, p_to: date }],
    ['savings_period_snapshot', { p_owner: owner, p_from: day, p_to: date }],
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
    'Cross-account and anonymous access restrictions passed for all six financial tables and five functions.',
  )
} finally {
  try {
    if (a && owner) {
      // Restore any reserved funds before removing their movements and income.
      if (savingsExpenses.length)
        valid(
          await a
            .from('transactions')
            .delete()
            .eq('user_id', owner)
            .in('id', savingsExpenses),
          'Clean savings expenses',
        )
      if (cleanupA.savings_movements.length)
        valid(
          await a
            .from('savings_movements')
            .delete()
            .eq('user_id', owner)
            .in('id', cleanupA.savings_movements),
          'Clean savings movements',
        )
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
    if (b && other && cleanupB.savings_goals.length)
      valid(
        await b
          .from('savings_goals')
          .delete()
          .eq('user_id', other)
          .in('id', cleanupB.savings_goals),
        'Clean other savings goal',
      )
    console.log('Synthetic financial records removed; demo data preserved.')
  } finally {
    await a?.auth.signOut({ scope: 'local' })
    await a?.auth.stopAutoRefresh()
    await b?.auth.signOut({ scope: 'local' })
    await server.close()
  }
}
