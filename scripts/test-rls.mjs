import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { assertIntegrationTarget } from './integration-target.mjs'

const {
  VITE_SUPABASE_URL: url,
  VITE_SUPABASE_PUBLISHABLE_KEY: key,
  TEST_USER_A_EMAIL,
  TEST_USER_A_PASSWORD,
  TEST_USER_B_EMAIL,
  TEST_USER_B_PASSWORD,
} = process.env
if (
  !url ||
  !key ||
  !TEST_USER_A_EMAIL ||
  !TEST_USER_A_PASSWORD ||
  !TEST_USER_B_EMAIL ||
  !TEST_USER_B_PASSWORD
) {
  throw new Error('Configure two dedicated integration test accounts.')
}
assertIntegrationTarget()

const client = () =>
  createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
const a = client()
const b = client()
const anonymous = client()

function valid(result, name) {
  assert.ok(!result.error, `${name} (${result.error?.code ?? 'unknown'})`)
  return result.data
}
function rejected(result, code, name) {
  assert.equal(result.error?.code, code, name)
}
function denied(result, name) {
  assert.ok(
    result.error?.code === '42501' ||
      (!result.error && Array.isArray(result.data) && result.data.length === 0),
    name,
  )
}
rejected(
  await anonymous.auth.signUp({
    email: `signup-test-${randomUUID()}@example.com`,
    password: randomUUID(),
  }),
  'signup_disabled',
  'Public email signup',
)
rejected(
  await anonymous.auth.signInAnonymously(),
  'anonymous_provider_disabled',
  'Anonymous signup',
)
console.log('Public email and anonymous signup are disabled.')

const userA = valid(
  await a.auth.signInWithPassword({
    email: TEST_USER_A_EMAIL,
    password: TEST_USER_A_PASSWORD,
  }),
  'Sign in A',
).user.id
const userB = valid(
  await b.auth.signInWithPassword({
    email: TEST_USER_B_EMAIL,
    password: TEST_USER_B_PASSWORD,
  }),
  'Sign in B',
).user.id
assert.notEqual(userA, userB, 'Use distinct accounts.')

const categoryA = randomUUID()
const categoryB = randomUUID()
const accountA = randomUUID()
const accountB = randomUUID()
const transactionA = randomUUID()
const transactionB = randomUUID()
const forged = randomUUID()
const name = 'RLS test ' + randomUUID()
const category = (id) => ({
  id,
  name: name + ' ' + id.slice(0, 8),
  kind: 'expense',
})
const transaction = (id, category_id, account_id = accountA) => ({
  account_id,
  id,
  category_id,
  kind: 'expense',
  amount_minor: 125,
  currency: 'NIO',
  transaction_date: '2026-01-01',
})

try {
  assert.equal(
    valid(
      await a.from('profiles').select('user_id').eq('user_id', userA),
      'Own profile',
    ).length,
    1,
  )
  denied(
    await b.from('profiles').select('user_id').eq('user_id', userA),
    'Cross-owner profile read',
  )
  denied(
    await b
      .from('profiles')
      .update({ display_name: 'RLS test' })
      .eq('user_id', userA)
      .select(),
    'Cross-owner profile update',
  )
  rejected(
    await b.from('profiles').insert({ user_id: userA }),
    '42501',
    'Cross-owner profile insert',
  )

  valid(
    await a.from('categories').insert(category(categoryA)),
    'Own category A',
  )
  valid(
    await b.from('categories').insert(category(categoryB)),
    'Own category B',
  )
  for (const [client, id] of [
    [a, accountA],
    [b, accountB],
  ]) {
    valid(
      await client
        .from('accounts')
        .insert({ id, name: name + ' account', kind: 'cash', currency: 'NIO' }),
      'Own financial account',
    )
  }
  valid(
    await a.from('transactions').insert(transaction(transactionA, categoryA)),
    'Own transaction A',
  )
  valid(
    await b
      .from('transactions')
      .insert(transaction(transactionB, categoryB, accountB)),
    'Own transaction B',
  )

  for (const [table, idA, idB] of [
    ['categories', categoryA, categoryB],
    ['transactions', transactionA, transactionB],
  ]) {
    assert.equal(
      valid(await a.from(table).select('id').eq('id', idA), 'Owner A read')
        .length,
      1,
    )
    assert.equal(
      valid(await b.from(table).select('id').eq('id', idB), 'Owner B read')
        .length,
      1,
    )
    denied(await a.from(table).select('id').eq('id', idB), 'A cannot read B')
    denied(await b.from(table).select('id').eq('id', idA), 'B cannot read A')
    denied(
      await anonymous.from(table).select('id').eq('id', idA),
      'Anonymous read',
    )
    denied(
      await b.from(table).update({ user_id: userB }).eq('id', idA).select(),
      'Cross-owner update',
    )
    denied(
      await b.from(table).delete().eq('id', idA).select(),
      'Cross-owner delete',
    )
  }
  denied(
    await anonymous.from('profiles').select('user_id'),
    'Anonymous profile read',
  )
  for (const [table, record, idColumn, id] of [
    ['profiles', { user_id: userA }, 'user_id', userA],
    ['categories', category(forged), 'id', categoryA],
    ['transactions', transaction(forged, categoryA), 'id', transactionA],
  ]) {
    rejected(
      await anonymous.from(table).insert(record),
      '42501',
      'Anonymous insert',
    )
    rejected(
      await anonymous.from(table).update(record).eq(idColumn, id),
      '42501',
      'Anonymous update',
    )
    rejected(
      await anonymous.from(table).delete().eq(idColumn, id),
      '42501',
      'Anonymous delete',
    )
  }
  rejected(
    await a.from('categories').insert({ ...category(forged), user_id: userB }),
    '42501',
    'Forged category owner',
  )
  rejected(
    await a
      .from('transactions')
      .insert({ ...transaction(forged, categoryB), user_id: userB }),
    '42501',
    'Forged transaction owner',
  )
  rejected(
    await a.from('transactions').insert(transaction(forged, categoryB)),
    '23503',
    'Cross-owner category relationship',
  )
  rejected(
    await a
      .from('transactions')
      .update({ category_id: categoryB })
      .eq('id', transactionA)
      .select(),
    '23503',
    'Cross-owner category update',
  )
  rejected(
    await a
      .from('transactions')
      .insert({ ...transaction(forged, categoryA), kind: 'income' }),
    '23503',
    'Category kind mismatch',
  )
  rejected(
    await a
      .from('transactions')
      .insert({ ...transaction(forged, categoryA), amount_minor: 0 }),
    '23514',
    'Invalid minor units',
  )
  for (const [changes, name] of [
    [{ amount_minor: -1 }, 'Negative amount'],
    [{ amount_minor: 9007199254740992 }, 'Unsafe integer amount'],
    [{ currency: 'EUR' }, 'Unsupported currency'],
    [{ kind: 'invalid' }, 'Unsupported transaction kind'],
    [{ description: 'x'.repeat(501) }, 'Oversized description'],
  ]) {
    rejected(
      await a
        .from('transactions')
        .insert({ ...transaction(forged, categoryA), ...changes }),
      '23514',
      name,
    )
  }
  rejected(
    await a.from('categories').insert({ ...category(forged), name: ' ' }),
    '23514',
    'Blank category name',
  )
  rejected(
    await a.from('categories').insert({
      ...category(forged),
      name: ` ${category(categoryA).name.toUpperCase()} `,
    }),
    '23505',
    'Duplicate normalized category name',
  )
  rejected(
    await a.from('categories').delete().eq('id', categoryA),
    '23503',
    'Referenced category deletion',
  )
  rejected(
    await a
      .from('categories')
      .update({ user_id: userB })
      .eq('id', categoryA)
      .select(),
    '42501',
    'Owner reassignment',
  )
  assert.equal(
    valid(
      await a
        .from('transactions')
        .update({ description: 'RLS test updated' })
        .eq('id', transactionA)
        .select('id'),
      'Own update',
    ).length,
    1,
  )
  assert.equal(
    valid(
      await a.from('transactions').delete().eq('id', transactionA).select('id'),
      'Own delete',
    ).length,
    1,
  )
  assert.equal(
    valid(
      await a.from('categories').delete().eq('id', categoryA).select('id'),
      'Own category delete',
    ).length,
    1,
  )
  console.log('Cross-account Data API isolation checks passed.')
} finally {
  for (const account of [a, b]) {
    await account
      .from('transactions')
      .delete()
      .in('id', [transactionA, transactionB, forged])
    await account
      .from('categories')
      .delete()
      .in('id', [categoryA, categoryB, forged])
    await account.from('accounts').delete().in('id', [accountA, accountB])
    await account.auth.signOut({ scope: 'local' })
  }
}
