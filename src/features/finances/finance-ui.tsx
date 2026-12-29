import { useEffect, useRef, type ReactNode } from 'react'
import { Pencil, Plus, Trash2, Inbox } from 'lucide-react'
import { useLocale } from '@/app/locale-context'
import { useUnsavedChanges } from '@/app/unsaved-changes-context'
import { Card } from '@/components/ui/card'
import { LoadingSkeleton } from '@/components/ui/loading-skeleton'
import { ActionMenu } from '@/components/ui/action-menu'
import {
  Button,
  ErrorNotice,
  Field,
  SuccessNotice,
} from '@/components/ui/form-controls'
import type { Currency, Account, SavingsGoal } from '@/lib/database.types'
import type { Category } from '@/features/transactions/transaction-domain'
import type { FieldError } from 'react-hook-form'
import type { Message } from '@/lib/i18n'

export function SectionHeading({
  title,
  description,
  action,
  onAdd,
  disabled,
}: {
  title: Message
  description?: Message
  action?: Message
  onAdd?: () => void
  disabled?: boolean
}) {
  const { t } = useLocale()
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold">{t(title)}</h2>
        {description && (
          <p className="text-sm text-muted-foreground">{t(description)}</p>
        )}
      </div>
      {action && onAdd && (
        <Button variant="primary" onClick={onAdd} disabled={disabled}>
          <Plus size={17} aria-hidden="true" />
          {t(action)}
        </Button>
      )}
    </div>
  )
}

export function FormCard({
  title,
  children,
  onSubmit,
  onCancel,
  pending,
  error,
  dirty,
}: {
  title: Message
  children: ReactNode
  onSubmit: React.FormEventHandler<HTMLFormElement>
  onCancel?: () => void
  pending: boolean
  error?: string
  dirty: boolean
}) {
  const { t } = useLocale()
  const { confirmDiscard } = useUnsavedChanges(dirty)
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    const form = formRef.current
    if (form && !form.contains(document.activeElement)) {
      form
        .querySelector<HTMLElement>(
          'input:not([type="hidden"]), select, textarea',
        )
        ?.focus()
    }
  }, [])
  return (
    <Card className="space-y-4 border-primary/35 shadow-md">
      <h3 className="text-lg font-semibold">{t(title)}</h3>
      <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-4">
        <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
          {children}
        </fieldset>
        {error && <ErrorNotice message={error} />}
        <div className="flex flex-wrap justify-end gap-2">
          {onCancel && (
            <Button
              onClick={() => {
                if (confirmDiscard()) onCancel()
              }}
              disabled={pending}
            >
              {t('Cancel')}
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={pending}>
            {t(pending ? 'Saving...' : 'Save')}
          </Button>
        </div>
      </form>
    </Card>
  )
}

export function RecordActions({
  onEdit,
  onDelete,
  name,
  disabled,
  inMenu = false,
}: {
  onEdit: () => void
  onDelete: () => void
  name: string
  disabled?: boolean
  inMenu?: boolean
}) {
  const { t } = useLocale()
  const actions = (
    <div className="grid gap-1">
      <Button
        className="w-full justify-start border-0 px-3"
        aria-label={t('Edit {name}', { name })}
        onClick={onEdit}
        disabled={disabled}
      >
        <Pencil size={16} aria-hidden="true" />
        {t('Edit')}
      </Button>
      <Button
        className="w-full justify-start border-0 px-3"
        aria-label={t('Delete {name}', { name })}
        variant="danger"
        onClick={onDelete}
        disabled={disabled}
      >
        <Trash2 size={16} aria-hidden="true" />
        {t('Delete')}
      </Button>
    </div>
  )
  return inMenu ? (
    actions
  ) : (
    <ActionMenu label={t('Actions for {name}', { name })}>{actions}</ActionMenu>
  )
}
export function DeleteConfirmation({
  onCancel,
  onConfirm,
  pending,
  error,
}: {
  onCancel: () => void
  onConfirm: () => void
  pending: boolean
  error?: string
}) {
  const { t } = useLocale()
  return (
    <Card className="space-y-3 border-destructive/40">
      <h3 className="font-semibold">{t('Delete record?')}</h3>
      <p className="text-sm text-muted-foreground">
        {t('Delete this record permanently?')}
      </p>
      {error && <ErrorNotice message={error} />}
      <div className="flex flex-wrap gap-2">
        <Button autoFocus disabled={pending} onClick={onCancel}>
          {t('Cancel')}
        </Button>
        <Button variant="danger" disabled={pending} onClick={onConfirm}>
          {t(pending ? 'Deleting...' : 'Confirm delete')}
        </Button>
      </div>
    </Card>
  )
}

export function LoadingRecords() {
  const { t } = useLocale()
  return <LoadingSkeleton label={t('Loading financial records...')} />
}

export function CurrencyField({
  children,
  error,
}: {
  children: React.ReactElement<{
    'aria-invalid'?: boolean
    'aria-describedby'?: string
  }>
  error?: FieldError
}) {
  const { t } = useLocale()
  return (
    <Field label={t('Currency')} error={error?.message}>
      {children}
    </Field>
  )
}
export function CurrencyOptions() {
  return (
    <>
      <option value="NIO">NIO</option>
      <option value="USD">USD</option>
    </>
  )
}

export function AccountOptions({
  accounts,
  currency,
}: {
  accounts: Account[]
  currency: Currency
}) {
  const { t } = useLocale()
  return (
    <>
      <option value="">{t('Select an account.')}</option>
      {accounts
        .filter((account) => account.currency === currency)
        .map((account) => (
          <option key={account.id} value={account.id}>
            {account.name}
          </option>
        ))}
    </>
  )
}
export function SavingsGoalOptions({
  goals,
  currency,
}: {
  goals: SavingsGoal[]
  currency: Currency
}) {
  const { t } = useLocale()
  return (
    <>
      <option value="">{t('General savings')}</option>
      {goals
        .filter((goal) => goal.currency === currency)
        .map((goal) => (
          <option key={goal.id} value={goal.id}>
            {goal.name}
          </option>
        ))}
    </>
  )
}
export function CategoryOptions({
  categories,
  kind,
}: {
  categories: Pick<Category, 'id' | 'kind' | 'name'>[]
  kind: 'income' | 'expense'
}) {
  const { t } = useLocale()
  return (
    <>
      <option value="">{t('Select category')}</option>
      {categories
        .filter((category) => category.kind === kind)
        .map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
    </>
  )
}

export function EmptyRecords({
  message,
  description,
}: {
  message: Message
  description?: Message
}) {
  const { t } = useLocale()
  return (
    <Card className="flex flex-col items-center gap-2 py-8 text-center">
      <span className="grid size-12 place-items-center rounded-xl bg-muted text-muted-foreground">
        <Inbox size={24} aria-hidden="true" />
      </span>
      <p className="font-semibold">{t(message)}</p>
      {description && (
        <p className="max-w-sm text-sm text-muted-foreground">
          {t(description)}
        </p>
      )}
    </Card>
  )
}

export function RecordFeedback({ message }: { message: Message | null }) {
  const { t } = useLocale()
  return message ? <SuccessNotice message={t(message)} /> : null
}
