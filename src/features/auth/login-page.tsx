import { useLocale } from '@/app/locale-context'
import { useState } from 'react'
import { Link, Navigate } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import { supabase } from '@/lib/supabase'
import { useAuth } from './auth-context'
import { AuthLayout } from './auth-layout'
import { authButtonClass, authInputClass } from './auth-styles'
import { loginSchema } from './auth-schemas'

export function LoginPage() {
  const { t, validation, error: localizedError } = useLocale()
  const { configured, loading, session } = useAuth()
  const [message, setMessage] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  })
  if (session) return <Navigate to="/" replace />

  const submit = handleSubmit(async (values) => {
    if (!supabase) return
    setMessage('')
    try {
      const { error } = await supabase.auth.signInWithPassword(values)
      if (error)
        setMessage(
          'Unable to sign in. Check your email and password and try again.',
        )
    } catch {
      setMessage('Unable to sign in. Please try again.')
    }
  })

  return (
    <AuthLayout title={t('Sign in')}>
      <p className="text-sm text-muted-foreground">
        {t('Access your private, invitation-only account.')}
      </p>
      {!configured && (
        <p role="alert" className="text-sm text-destructive">
          {t('Supabase configuration is required before signing in.')}
        </p>
      )}
      <form className="space-y-4" onSubmit={submit} noValidate>
        <label className="block space-y-1 text-sm font-medium">
          {t('Email')}
          <input
            {...register('email')}
            type="email"
            autoComplete="email"
            className={authInputClass}
            aria-invalid={Boolean(errors.email)}
          />
        </label>
        {errors.email && (
          <p role="alert" className="text-sm text-destructive">
            {validation(errors.email.message ?? 'Check the value entered.')}
          </p>
        )}
        <label className="block space-y-1 text-sm font-medium">
          {t('Password')}
          <input
            {...register('password')}
            type="password"
            autoComplete="current-password"
            className={authInputClass}
            aria-invalid={Boolean(errors.password)}
          />
        </label>
        {errors.password && (
          <p role="alert" className="text-sm text-destructive">
            {validation(errors.password.message ?? 'Check the value entered.')}
          </p>
        )}
        {message && (
          <p role="alert" className="text-sm text-destructive">
            {localizedError(message)}
          </p>
        )}
        <button
          className={authButtonClass}
          disabled={!configured || loading || isSubmitting}
        >
          {isSubmitting ? t('Signing in...') : t('Sign in')}
        </button>
      </form>
      <Link
        to="/forgot-password"
        className="block text-center text-sm font-medium text-primary"
      >
        {t('Forgot password?')}
      </Link>
    </AuthLayout>
  )
}
