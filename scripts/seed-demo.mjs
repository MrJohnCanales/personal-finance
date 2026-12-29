import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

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
  'Configure two dedicated local accounts in .env.test.local.',
)
assert.ok(
  ['127.0.0.1', 'localhost'].includes(new URL(url).hostname),
  'Seeding is restricted to local Supabase.',
)
const publicKey =
  key.startsWith('sb_publishable_') ||
  (() => {
    try {
      return (
        JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString())
          .role === 'anon'
      )
    } catch {
      return false
    }
  })()
assert.ok(publicKey, 'Use a publishable or legacy anon key.')

const templates = [
  {
    category: 'Salary',
    kind: 'income',
    currency: 'NIO',
    day: 1,
    amount: 2350000,
    description: 'Monthly salary',
  },
  {
    category: 'Freelance',
    kind: 'income',
    currency: 'USD',
    day: 5,
    amount: 35000,
    description: 'Freelance project',
  },
  {
    category: 'Other income',
    kind: 'income',
    currency: 'NIO',
    day: 16,
    amount: 120000,
    description: 'Side project',
  },
  {
    category: 'Housing',
    kind: 'expense',
    currency: 'NIO',
    day: 2,
    amount: 650000,
    description: 'Rent',
  },
  {
    category: 'Groceries',
    kind: 'expense',
    currency: 'NIO',
    day: 3,
    amount: 145075,
    description: 'Weekly groceries',
  },
  {
    category: 'Transport',
    kind: 'expense',
    currency: 'NIO',
    day: 4,
    amount: 58000,
    description: 'Fuel and transport',
  },
  {
    category: 'Utilities',
    kind: 'expense',
    currency: 'NIO',
    day: 7,
    amount: 125000,
    description: 'Electricity and water',
  },
  {
    category: 'Dining',
    kind: 'expense',
    currency: 'NIO',
    day: 9,
    amount: 68550,
    description: 'Lunch with friends',
  },
  {
    category: 'Health',
    kind: 'expense',
    currency: 'NIO',
    day: 11,
    amount: 45500,
    description: 'Pharmacy',
  },
  {
    category: 'Subscriptions',
    kind: 'expense',
    currency: 'USD',
    day: 12,
    amount: 1299,
    description: 'Streaming service',
  },
  {
    category: 'Education',
    kind: 'expense',
    currency: 'USD',
    day: 14,
    amount: 4999,
    description: 'Online course',
  },
  {
    category: 'Groceries',
    kind: 'expense',
    currency: 'NIO',
    day: 15,
    amount: 119990,
    description: 'Market groceries',
  },
  {
    category: 'Transport',
    kind: 'expense',
    currency: 'NIO',
    day: 18,
    amount: 45000,
    description: 'Taxi and fuel',
  },
  {
    category: 'Entertainment',
    kind: 'expense',
    currency: 'NIO',
    day: 20,
    amount: 76500,
    description: 'Weekend outing',
  },
  {
    category: 'Shopping',
    kind: 'expense',
    currency: 'USD',
    day: 22,
    amount: 6750,
    description: 'Home supplies',
  },
  {
    category: 'Dining',
    kind: 'expense',
    currency: 'NIO',
    day: 24,
    amount: 53000,
    description: 'Dinner',
  },
  {
    category: 'Freelance',
    kind: 'income',
    currency: 'USD',
    day: 25,
    amount: 17500,
    description: 'Consulting invoice',
  },
  {
    category: 'Groceries',
    kind: 'expense',
    currency: 'NIO',
    day: 27,
    amount: 97535,
    description: 'Household groceries',
  },
]

function stableId(identity) {
  const hex = createHash('sha256').update(identity).digest('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

function calendarDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

async function seed(email, password, accountIndex) {
  const client = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
  try {
    const signedIn = await client.auth.signInWithPassword({ email, password })
    assert.ok(
      !signedIn.error && signedIn.data.user,
      'Test account authentication failed.',
    )
    const owner = signedIn.data.user.id
    const accountRows = ['NIO', 'USD'].map((currency) => ({
      id: stableId('demo-account-v1:' + owner + ':' + currency),
      user_id: owner,
      name: 'Demo - ' + currency + ' cash',
      kind: 'cash',
      currency,
      opening_balance_minor: 0,
    }))
    const createdAccounts = await client
      .from('accounts')
      .upsert(accountRows, { onConflict: 'id', ignoreDuplicates: true })
    assert.ok(
      !createdAccounts.error,
      'Could not create demo financial accounts.',
    )
    const accountIds = Object.fromEntries(
      accountRows.map((row) => [row.currency, row.id]),
    )
    const categoryRows = [
      ...new Map(
        templates.map((template) => {
          const name = 'Demo - ' + template.category
          return [
            template.category,
            {
              id: stableId(`demo-category-v1:${owner}:${template.category}`),
              user_id: owner,
              name,
              kind: template.kind,
            },
          ]
        }),
      ).values(),
    ]
    const createdCategories = await client
      .from('categories')
      .upsert(categoryRows, { onConflict: 'id', ignoreDuplicates: true })
      .select('id')
    assert.ok(
      !createdCategories.error,
      'Could not create demo categories. Check for conflicting demo category names.',
    )
    const actualCategories = await client
      .from('categories')
      .select('id,kind')
      .eq('user_id', owner)
      .in(
        'id',
        categoryRows.map((row) => row.id),
      )
    assert.ok(
      !actualCategories.error &&
        actualCategories.data.length === categoryRows.length,
      'Could not verify demo categories.',
    )
    assert.ok(
      categoryRows.every((row) =>
        actualCategories.data.some(
          (actual) => actual.id === row.id && actual.kind === row.kind,
        ),
      ),
      'A previously seeded category has a different type.',
    )
    const categoryMap = new Map(categoryRows.map((row) => [row.name, row.id]))
    const rows = []
    const now = new Date()
    for (let offset = 5; offset >= 0; offset--) {
      const first = new Date(now.getFullYear(), now.getMonth() - offset, 1)
      const monthKey = calendarDate(first).slice(0, 7)
      for (const [index, template] of templates.entries()) {
        const date = new Date(
          first.getFullYear(),
          first.getMonth(),
          template.day,
        )
        if (calendarDate(date) > calendarDate(now)) continue
        const variation =
          (offset + accountIndex * 3) *
          ((index % 4) + 1) *
          (template.currency === 'NIO' ? 1375 : 113)
        rows.push({
          id: stableId(`demo-transaction-v1:${owner}:${monthKey}:${index}`),
          user_id: owner,
          category_id: categoryMap.get('Demo - ' + template.category),
          account_id: accountIds[template.currency],
          kind: template.kind,
          currency: template.currency,
          amount_minor: template.amount + variation,
          description: 'Demo - ' + template.description,
          transaction_date: calendarDate(date),
        })
      }
    }
    const inserted = await client
      .from('transactions')
      .upsert(rows, { onConflict: 'id', ignoreDuplicates: true })
      .select('id')
    assert.ok(!inserted.error, 'Could not seed demo transactions.')
    console.log(
      `Test account ${accountIndex + 1}: ${createdCategories.data.length} new categories, ${inserted.data.length} new transactions (${rows.length} planned seed transactions).`,
    )
    return owner
  } finally {
    await client.auth.signOut({ scope: 'local' })
  }
}

const first = await seed(TEST_USER_A_EMAIL, TEST_USER_A_PASSWORD, 0)
const second = await seed(TEST_USER_B_EMAIL, TEST_USER_B_PASSWORD, 1)
assert.notEqual(first, second, 'Use distinct disposable test accounts.')
console.log('Local demo data is ready.')
