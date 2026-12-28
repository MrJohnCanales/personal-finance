import assert from 'node:assert/strict'
import { isPublicSupabaseKey } from '../src/lib/supabase-key.ts'
import {
  isLocalSupabaseUrl,
  parseSupabaseUrl,
} from '../src/lib/supabase-url.ts'

export function assertIntegrationTarget() {
  const url = parseSupabaseUrl(process.env.VITE_SUPABASE_URL)
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  assert.ok(
    url && key && isPublicSupabaseKey(key),
    'Use a valid Supabase origin and public API key.',
  )
  if (process.argv.includes('--hosted')) {
    assert.ok(
      url.protocol === 'https:' &&
        !isLocalSupabaseUrl(url) &&
        url.origin === process.env.TEST_HOSTED_ORIGIN,
      'Hosted tests require an explicitly matching HTTPS TEST_HOSTED_ORIGIN.',
    )
  } else {
    assert.ok(
      isLocalSupabaseUrl(url),
      'Integration tests use local Supabase by default.',
    )
  }
}
