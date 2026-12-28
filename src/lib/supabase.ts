import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

import { isPublicSupabaseKey } from './supabase-key'
import { parseSupabaseUrl } from './supabase-url'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabase = (() => {
  const parsed = parseSupabaseUrl(url)
  if (!parsed || !key || !isPublicSupabaseKey(key)) return null
  try {
    return createClient<Database>(parsed.origin, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    })
  } catch {
    return null
  }
})()
