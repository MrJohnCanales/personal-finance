import { useState } from 'react'
import { Link } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import { supabase } from '@/lib/supabase'
import { AuthLayout } from './auth-layout'
import { authButtonClass, authInputClass } from './auth-styles'
import { emailSchema } from './auth-schemas'

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof emailSchema>>({
    resolver: zodResolver(emailSchema),
  })
  const submit = handleSubmit(async ({ email }) => {
    if (!supabase) return
    try {
      await supabase.auth.resetPasswordForEmail(email)
    } catch {
      /* Keep account existence private. */
    } finally {
      setSent(true)
    }
  })
  return (
    <AuthLayout title="Reset password">
      <p className="text-sm text-muted-foreground">
        Enter your email to request a recovery link.
      </p>
      {sent ? (
        <p role="status" className="text-sm">
          If an account exists and the request can be processed, a recovery
          email will arrive shortly.
        </p>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <label className="block space-y-1 text-sm font-medium">
            Email
            <input
              {...register('email')}
              type="email"
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              className={authInputClass}
            />
          </label>
          {errors.email && (
            <p role="alert" className="text-sm text-destructive">
              {errors.email.message}
            </p>
          )}
          <button
            disabled={!supabase || isSubmitting}
            className={authButtonClass}
          >
            {isSubmitting ? 'Sending...' : 'Send recovery link'}
          </button>
        </form>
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
