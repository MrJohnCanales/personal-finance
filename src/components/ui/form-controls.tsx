import { useLocale } from '@/app/locale-context'
import {
  cloneElement,
  useId,
  type ComponentProps,
  type ReactElement,
} from 'react'
import { cn } from '@/lib/utils'

export const inputClass =
  'min-h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-sm disabled:opacity-50'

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
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50',
        variant === 'primary'
          ? 'bg-primary text-primary-foreground'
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
