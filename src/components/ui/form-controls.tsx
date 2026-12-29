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
  'min-h-12 w-full min-w-0 rounded-xl border border-input bg-card px-3 py-2 text-base sm:text-sm transition-colors focus:border-primary aria-invalid:border-destructive disabled:opacity-50'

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
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-[background-color,color,box-shadow,transform] motion-safe:active:scale-[0.98] motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50',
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
  hideLabel = false,
  children,
}: {
  label: string
  error?: string
  hideLabel?: boolean
  children: ReactElement<{
    id?: string
    'aria-invalid'?: boolean
    'aria-describedby'?: string
  }>
}) {
  const errorId = useId()
  const fieldId = children.props.id ?? `${errorId}-field`
  const { validation } = useLocale()
  return (
    <div
      className={cn('min-w-0 text-sm font-medium', !hideLabel && 'space-y-1.5')}
    >
      <label htmlFor={fieldId} className={hideLabel ? 'sr-only' : 'block'}>
        {label}
      </label>
      {cloneElement(children, {
        id: fieldId,
        'aria-invalid': Boolean(error),
        'aria-describedby': error ? errorId : undefined,
      })}
      {error && (
        <span
          id={errorId}
          role="alert"
          className={cn(
            'block text-xs text-destructive',
            hideLabel && 'mt-1.5',
          )}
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
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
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
      className="feedback-enter flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-4 py-3 text-sm font-semibold text-primary"
    >
      <CheckCircle2 size={19} className="shrink-0" aria-hidden="true" />{' '}
      {message}
    </p>
  )
}
