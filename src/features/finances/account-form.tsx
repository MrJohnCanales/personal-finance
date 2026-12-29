import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useLocale } from '@/app/locale-context'
import { Field, inputClass } from '@/components/ui/form-controls'
import type { Account } from '@/lib/database.types'
import { decimalAmount } from '@/lib/money'
import {
  accountSchema,
  accountKinds,
  accountLabels,
  type AccountValues,
} from './finance-domain'
import { CurrencyField, CurrencyOptions, FormCard } from './finance-ui'

export function AccountForm({
  record,
  onSave,
  onCancel,
  pending,
  error,
}: {
  record?: Account
  onSave: (values: AccountValues) => void
  onCancel?: () => void
  pending: boolean
  error?: string
}) {
  const { t, language } = useLocale()
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<AccountValues>({
    resolver: zodResolver(accountSchema(language)),
    defaultValues: {
      name: record?.name ?? '',
      kind: record?.kind ?? 'cash',
      currency: record?.currency ?? 'NIO',
      opening: decimalAmount(record?.opening_balance_minor ?? 0),
    },
  })
  return (
    <FormCard
      dirty={isDirty}
      title={record ? 'Edit account' : 'New account'}
      onSubmit={handleSubmit(onSave)}
      onCancel={onCancel}
      pending={pending}
      error={error}
    >
      <Field label={t('Account name')} error={errors.name?.message}>
        <input
          {...register('name')}
          className={inputClass}
          maxLength={80}
          autoFocus
        />
      </Field>
      <Field label={t('Account type')}>
        <select {...register('kind')} className={inputClass}>
          {accountKinds.map((kind) => (
            <option value={kind} key={kind}>
              {t(accountLabels[kind])}
            </option>
          ))}
        </select>
      </Field>
      <CurrencyField>
        <select {...register('currency')} className={inputClass}>
          <CurrencyOptions />
        </select>
      </CurrencyField>
      <div className="space-y-1.5">
        <Field label={t('Opening balance')} error={errors.opening?.message}>
          <input
            {...register('opening')}
            className={inputClass}
            inputMode="decimal"
          />
        </Field>
        <p className="text-xs text-muted-foreground">
          {t('Opening balance before assigned activity.')}
        </p>
      </div>
    </FormCard>
  )
}
