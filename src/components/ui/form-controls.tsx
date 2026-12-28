import { useLocale } from '@/app/locale-context'
import {
  cloneElement,
  useId,
  type ComponentProps,
  type ReactElement,
} from 'react'
import { cn } from '@/lib/utils'
import { CheckCircle2 } from 'lucide-react'

export const inputClass =
  'min-h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 py-2 text-base sm:text-sm transition-colors focus:border-primary disabled:opacity-50'

export function Button({
  className,
  variant = 'secondary',
  ...props
}: ComponentProps<'button'> & {
  variant?: 'primary' | 'secondary' | 'danger'
}) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary'
          ? 'bg-primary text-primary-foreground shadow-sm hover:opacity-90'
          : 'border border-border hover:bg-muted',
        variant === 'danger' && 'text-destructive',
        className,
      )}
      {...props}
    />
  )
}

export function Field({
  label,
  error,
  children,
}: {
  label: string
  error?: string
  children: ReactElement<{
    'aria-invalid'?: boolean
    'aria-describedby'?: string
  }>
}) {
  const errorId = useId()
  const { validation } = useLocale()
  return (
    <div className="min-w-0 space-y-1.5 text-sm font-medium">
      <label className="block space-y-1.5">
        <span>{label}</span>
        {cloneElement(children, {
          'aria-invalid': Boolean(error),
          'aria-describedby': error ? errorId : undefined,
        })}
      </label>
      {error && (
        <span
          id={errorId}
          role="alert"
          className="block text-xs text-destructive"
        >
          {validation(error)}
        </span>
      )}
    </div>
  )
}

export function ErrorNotice({
  message,
  retry,
}: {
  message: string
  retry?: () => void
}) {
  const { t, error } = useLocale()
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 p-3 text-sm text-destructive"
    >
      {error(message)}
      {retry && <Button onClick={retry}>{t('Retry')}</Button>}
    </div>
  )
}

export function SuccessNotice({ message }: { message: string }) {
  return (
    <p
      role="status"
      className="flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-4 py-3 text-sm font-semibold text-primary"
    >
      <CheckCircle2 size={19} className="shrink-0" aria-hidden="true" />{' '}
      {message}
    </p>
  )
}
