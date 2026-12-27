import { describe, expect, it } from 'vitest'
import { isPublicSupabaseKey } from '@/lib/supabase-key'

const legacyKey = (role: string) =>
  'header.' + btoa(JSON.stringify({ role })) + '.signature'

describe('Supabase client configuration', () => {
  it('accepts publishable and legacy anon keys', () => {
    expect(isPublicSupabaseKey('sb_publishable_example')).toBe(true)
    expect(isPublicSupabaseKey(legacyKey('anon'))).toBe(true)
  })
  it('rejects secret, service role and malformed keys', () => {
    expect(isPublicSupabaseKey('sb_secret_example')).toBe(false)
    expect(isPublicSupabaseKey(legacyKey('service_role'))).toBe(false)
    expect(isPublicSupabaseKey('invalid')).toBe(false)
  })
})
