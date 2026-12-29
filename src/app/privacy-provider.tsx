import { useState, type ReactNode } from 'react'
import { useAuth } from '@/features/auth/auth-context'
import { PrivacyContext } from './privacy-context'

function PrivacyScope({
  children,
  owner,
}: {
  children: ReactNode
  owner: string | undefined
}) {
  const key = `personal-finance-privacy:${owner ?? 'signed-out'}`
  const [hidden, setHidden] = useState(() => {
    try {
      return Boolean(owner) && localStorage.getItem(key) === 'enabled'
    } catch {
      return false
    }
  })
  const toggle = () => {
    const next = !hidden
    setHidden(next)
    if (owner) {
      try {
        localStorage.setItem(key, next ? 'enabled' : 'disabled')
      } catch {
        /* Keep the in-memory preference. */
      }
    }
  }
  return (
    <PrivacyContext.Provider value={{ hidden, toggle }}>
      {children}
    </PrivacyContext.Provider>
  )
}

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  return (
    <PrivacyScope
      key={session?.user.id ?? 'signed-out'}
      owner={session?.user.id}
    >
      {children}
    </PrivacyScope>
  )
}
