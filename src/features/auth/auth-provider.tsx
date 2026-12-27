import { useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(Boolean(supabase))

  useEffect(() => {
    if (!supabase) return
    let owner: string | undefined
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (owner !== next?.user.id || event === 'SIGNED_OUT') {
        queryClient.clear()
      }
      owner = next?.user.id
      setSession(next)
      setLoading(false)
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient])

  return (
    <AuthContext.Provider
      value={{ session, loading, configured: Boolean(supabase) }}
    >
      {children}
    </AuthContext.Provider>
  )
}
