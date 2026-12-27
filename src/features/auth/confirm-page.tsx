import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { supabase } from '@/lib/supabase'
import { AuthLayout } from './auth-layout'
import { authButtonClass } from './auth-styles'

export function ConfirmPage() {
  const navigate = useNavigate()
  const [link] = useState(() => {
    const params = new URLSearchParams(window.location.hash.slice(1))
    const token = params.get('token_hash')
    const type = params.get('type')
    return token && (type === 'invite' || type === 'recovery')
      ? ({ token, type } as const)
      : null
  })
  const [status, setStatus] = useState<'ready' | 'loading' | 'error'>('ready')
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
        link?.type === 'invite' ? 'Accept invitation' : 'Confirm password reset'
      }
    >
      {!link || status === 'error' ? (
        <p role="alert" className="text-sm text-destructive">
          This link is invalid or expired. Request a new recovery link or
          contact your administrator.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Continue to verify your one-time link and choose a password.
          </p>
          <button
            className={authButtonClass}
            disabled={!supabase || status === 'loading'}
            onClick={confirm}
          >
            {status === 'loading' ? 'Verifying...' : 'Continue'}
          </button>
        </>
      )}
      <Link
        to="/login"
        className="block text-center text-sm font-medium text-primary"
      >
        Return to sign in
      </Link>
    </AuthLayout>
  )
}
