import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useLocale } from '@/app/locale-context'
import { useUnsavedChanges } from '@/app/unsaved-changes-context'
import { Card } from '@/components/ui/card'
import { LoadingSkeleton } from '@/components/ui/loading-skeleton'
import {
  Button,
  ErrorNotice,
  Field,
  inputClass,
  SuccessNotice,
} from '@/components/ui/form-controls'
import { useAuth } from '@/features/auth/auth-context'
import { transactionKey } from '@/features/transactions/transaction-data'
import { formatExchangeRate, parseExchangeRate } from '@/lib/exchange-rate'
import { supabase } from '@/lib/supabase'
import type { Currency } from '@/lib/database.types'

const preferencesKey = (owner: string) =>
  ['currency-preferences', owner] as const

type Preferences = {
  preferred_currency: Currency
  exchange_rate: number | null
}
type Values = { currency: Currency; rate: string }

async function loadPreferences(
  owner: string,
  signal: AbortSignal,
): Promise<Preferences> {
  if (!supabase) throw new Error('Supabase configuration is required.')
  const { data, error } = await supabase
    .from('profiles')
    .select('preferred_currency, exchange_rate')
    .eq('user_id', owner)
    .abortSignal(signal)
    .single()
  if (error || !data) throw new Error('Unable to load currency preferences.')
  return data
}

function CurrencyForm({
  owner,
  preferences,
}: {
  owner: string
  preferences: Preferences
}) {
  const { t, language } = useLocale()
  const client = useQueryClient()
  const schema = z.object({
    currency: z.enum(['USD', 'NIO']),
    rate: z
      .string()
      .refine(
        (value) => parseExchangeRate(value, language) !== null,
        'Enter a positive exchange rate with up to four decimal places.',
      ),
  })
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      currency: preferences.preferred_currency,
      rate: preferences.exchange_rate
        ? formatExchangeRate(preferences.exchange_rate)
        : '',
    },
  })
  const { allowLeave } = useUnsavedChanges(isDirty)
  const save = useMutation({
    mutationFn: async (values: Values) => {
      const rate = parseExchangeRate(values.rate, language)
      if (!supabase || rate === null)
        throw new Error('Unable to save currency preferences.')
      const { error } = await supabase.rpc('save_currency_preferences', {
        p_owner: owner,
        p_currency: values.currency,
        p_rate: rate,
      })
      if (error) throw new Error('Unable to save currency preferences.')
      return { preferred_currency: values.currency, exchange_rate: rate }
    },
    onSuccess: async (data) => {
      reset({
        currency: data.preferred_currency,
        rate: formatExchangeRate(data.exchange_rate),
      })
      allowLeave()
      client.setQueryData(preferencesKey(owner), data)
      await client.invalidateQueries({ queryKey: transactionKey(owner) })
    },
  })
  return (
    <form
      onSubmit={handleSubmit((values) => save.mutate(values))}
      noValidate
      className="space-y-4"
    >
      <fieldset disabled={save.isPending} className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Reporting currency')} error={errors.currency?.message}>
          <select {...register('currency')} className={inputClass}>
            <option>USD</option>
            <option>NIO</option>
          </select>
        </Field>
        <Field
          label={t('Exchange rate (NIO per USD)')}
          error={errors.rate?.message}
        >
          <input
            {...register('rate')}
            inputMode="decimal"
            className={inputClass}
            placeholder="36.5000"
          />
        </Field>
      </fieldset>
      <p className="text-sm text-muted-foreground">
        {t(
          'Saving applies this rate to transactions without a recorded rate, including existing transactions. Previously recorded rates are preserved.',
        )}
      </p>
      {save.isError && <ErrorNotice message={save.error.message} />}
      {save.isSuccess && (
        <SuccessNotice message={t('Currency preferences saved.')} />
      )}
      <Button variant="primary" type="submit" disabled={save.isPending}>
        {t('Save')}
      </Button>
    </form>
  )
}

export function CurrencyPreferences() {
  const { session } = useAuth()
  const { t } = useLocale()
  const owner = session?.user.id ?? ''
  const query = useQuery({
    queryKey: preferencesKey(owner),
    queryFn: ({ signal }) => loadPreferences(owner, signal),
    enabled: Boolean(owner),
  })
  if (!owner) return null
  return (
    <Card className="mt-5 space-y-4">
      <h2 className="font-semibold">{t('Currency preferences')}</h2>
      <p className="text-sm text-muted-foreground">
        {t(
          'Combine income and expenses in your preferred currency using recorded exchange rates.',
        )}
      </p>
      {query.isPending ? (
        <LoadingSkeleton
          label={t('Loading currency preferences...')}
          kind="list"
        />
      ) : query.isError ? (
        <ErrorNotice
          message={query.error.message}
          retry={() => void query.refetch()}
        />
      ) : (
        <CurrencyForm owner={owner} preferences={query.data} />
      )}
    </Card>
  )
}
