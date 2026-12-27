import { useLocale } from '@/app/locale-context'
import { useEffect, useState } from 'react'
import { isLanguage } from '@/lib/i18n'
import { Link, useNavigate } from 'react-router'
import { supabase } from '@/lib/supabase'
import { AuthLayout } from './auth-layout'
import { authButtonClass } from './auth-styles'

export function ConfirmPage() {
  const { t, setLanguage } = useLocale()
  const navigate = useNavigate()
  const [link] = useState(() => {
    const params = new URLSearchParams(window.location.hash.slice(1))
    const token = params.get('token_hash')
    const type = params.get('type')
    const language = params.get('lang')
    return token && (type === 'invite' || type === 'recovery')
      ? ({
          token,
          type,
          language: isLanguage(language) ? language : null,
        } as const)
      : null
  })
  const [status, setStatus] = useState<'ready' | 'loading' | 'error'>('ready')
  useEffect(() => {
    if (link?.language) setLanguage(link.language)
  }, [link, setLanguage])
  async function confirm() {
    if (!supabase || !link || status !== 'ready') return
    setStatus('loading')
    window.history.replaceState(window.history.state, '', '/auth/confirm')
    try {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: link.token,
        type: link.type,
      })
      if (error) {
        setStatus('error')
        return
      }
      navigate('/update-password', { replace: true })
    } catch {
      setStatus('error')
    }
  }
  return (
    <AuthLayout
      title={
        link?.type === 'invite'
          ? t('Accept invitation')
          : t('Confirm password reset')
      }
    >
      {!link || status === 'error' ? (
        <p role="alert" className="text-sm text-destructive">
          {t(
            'This link is invalid or expired. Request a new recovery link or contact your administrator.',
          )}
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {t('Continue to verify your one-time link and choose a password.')}
          </p>
          <button
            className={authButtonClass}
            disabled={!supabase || status === 'loading'}
            onClick={confirm}
          >
            {status === 'loading' ? t('Verifying...') : t('Continue')}
          </button>
        </>
      )}
      <Link
        to="/login"
        className="block text-center text-sm font-medium text-primary"
      >
        {t('Return to sign in')}
      </Link>
    </AuthLayout>
  )
}
