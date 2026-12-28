import { describe, expect, it } from 'vitest'
import { isPublicSupabaseKey } from '@/lib/supabase-key'
import { isLocalSupabaseUrl, parseSupabaseUrl } from '@/lib/supabase-url'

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

  it('accepts HTTPS origins and loopback HTTP for local development', () => {
    expect(parseSupabaseUrl('https://project.supabase.co/')?.origin).toBe(
      'https://project.supabase.co',
    )
    const local = parseSupabaseUrl('http://127.0.0.1:54321')
    expect(local?.origin).toBe('http://127.0.0.1:54321')
    expect(local && isLocalSupabaseUrl(local)).toBe(true)
  })

  it('rejects insecure external origins, credentials, paths, queries and fragments', () => {
    for (const url of [
      'http://project.supabase.co',
      'https://user:password@project.supabase.co',
      'https://project.supabase.co/rest/v1',
      'https://project.supabase.co/?secret=example',
      'https://project.supabase.co/#example',
      'not a URL',
    ]) {
      expect(parseSupabaseUrl(url)).toBeNull()
    }
  })
})
