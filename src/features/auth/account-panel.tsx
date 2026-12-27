import { useLocale } from '@/app/locale-context'
import { useState } from 'react'
import { Link } from 'react-router'
import { Card } from '@/components/ui/card'
import { supabase } from '@/lib/supabase'
import { useAuth } from './auth-context'

export function AccountPanel() {
  const { t } = useLocale()
  const { session } = useAuth()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  async function logout() {
    if (!supabase) return
    setPending(true)
    setFailed(false)
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }
  return (
    <Card className="mt-5 space-y-4">
      <h2 className="font-semibold">{t('Account')}</h2>
      <p className="break-all text-sm text-muted-foreground">
        {session?.user.email}
      </p>
      <Link
        className="block text-sm font-medium text-primary"
        to="/update-password"
      >
        {t('Change password')}
      </Link>
      <button
        className="min-h-11 rounded-lg border border-border px-4 text-sm font-medium text-destructive disabled:opacity-50"
        disabled={pending}
        onClick={logout}
      >
        {pending ? t('Signing out...') : t('Sign out')}
      </button>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {t('Unable to sign out. Please try again.')}
        </p>
      )}
    </Card>
  )
}
