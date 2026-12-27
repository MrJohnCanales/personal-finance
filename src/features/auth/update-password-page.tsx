import { useLocale } from '@/app/locale-context'
import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import { supabase } from '@/lib/supabase'
import { useAuth } from './auth-context'
import { AuthLayout } from './auth-layout'
import { authButtonClass, authInputClass } from './auth-styles'
import { passwordSchema } from './auth-schemas'

export function UpdatePasswordPage() {
  const { t, validation, error: localizedError } = useLocale()
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const [message, setMessage] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
  })
  if (loading)
    return (
      <AuthLayout title={t('Choose a password')}>
        <p role="status">{t('Checking session...')}</p>
      </AuthLayout>
    )
  if (!session) return <Navigate to="/login" replace />
  const submit = handleSubmit(async ({ password }) => {
    if (!supabase) return
    setMessage('')
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) {
        setMessage(
          'Unable to update your password. Request a fresh recovery link and try again.',
        )
        return
      }
      navigate('/', { replace: true })
    } catch {
      setMessage('Unable to update your password. Please try again.')
    }
  })
  return (
    <AuthLayout title={t('Choose a password')}>
      <p className="text-sm text-muted-foreground">
        {t('Use at least 12 characters.')}
      </p>
      <form onSubmit={submit} noValidate className="space-y-4">
        <label className="block space-y-1 text-sm font-medium">
          {t('New password')}
          <input
            {...register('password')}
            type="password"
            autoComplete="new-password"
            className={authInputClass}
            aria-invalid={Boolean(errors.password)}
          />
        </label>
        {errors.password && (
          <p role="alert" className="text-sm text-destructive">
            {validation(errors.password.message ?? 'Check the value entered.')}
          </p>
        )}
        <label className="block space-y-1 text-sm font-medium">
          {t('Confirm password')}
          <input
            {...register('confirmPassword')}
            type="password"
            autoComplete="new-password"
            className={authInputClass}
            aria-invalid={Boolean(errors.confirmPassword)}
          />
        </label>
        {errors.confirmPassword && (
          <p role="alert" className="text-sm text-destructive">
            {validation(
              errors.confirmPassword.message ?? 'Check the value entered.',
            )}
          </p>
        )}
        {message && (
          <p role="alert" className="text-sm text-destructive">
            {localizedError(message)}
          </p>
        )}
        <button className={authButtonClass} disabled={isSubmitting}>
          {isSubmitting ? t('Saving...') : t('Save password')}
        </button>
      </form>
      <Link
        to="/"
        className="block text-center text-sm font-medium text-primary"
      >
        {t('Return to dashboard')}
      </Link>
    </AuthLayout>
  )
}
