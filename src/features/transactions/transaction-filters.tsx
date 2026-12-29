import { useLocale } from '@/app/locale-context'
import { useId, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Search, SlidersHorizontal, ChevronDown, X } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button, Field, inputClass } from '@/components/ui/form-controls'
import type { Account } from '@/lib/database.types'
import {
  defaultFilters,
  filterSchema,
  type Category,
  type Filters,
} from './transaction-domain'

export function TransactionFilters({
  categories,
  accounts,
  initial,
  onApply,
}: {
  categories: Category[]
  accounts: Account[]
  initial: Filters
  onApply: (values: Filters) => void
}) {
  const { t, kindLabel, date } = useLocale()
  const detailsId = useId()
  const [expanded, setExpanded] = useState(() =>
    Object.keys(defaultFilters).some(
      (key) =>
        key !== 'search' &&
        initial[key as keyof Filters] !== defaultFilters[key as keyof Filters],
    ),
  )
  const activeCount = Object.keys(defaultFilters).filter(
    (key) =>
      initial[key as keyof Filters] !== defaultFilters[key as keyof Filters],
  ).length
  const filterLabels: Record<keyof Filters, string> = {
    search: initial.search,
    kind: initial.kind ? kindLabel(initial.kind) : '',
    currency: initial.currency,
    category:
      categories.find((category) => category.id === initial.category)?.name ??
      t('Category filter'),
    account:
      initial.account === 'unassigned'
        ? t('Unassigned')
        : (accounts.find((account) => account.id === initial.account)?.name ??
          t('Account filter')),
    from: initial.from ? `${t('From date')}: ${date(initial.from)}` : '',
    to: initial.to ? `${t('To date')}: ${date(initial.to)}` : '',
    sort: t(
      initial.sort === 'oldest'
        ? 'Oldest date'
        : initial.sort === 'highest'
          ? 'Highest amount by currency'
          : 'Lowest amount by currency',
    ),
  }
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Filters>({
    resolver: zodResolver(filterSchema),
    defaultValues: initial,
  })
  return (
    <Card className="p-3 sm:p-4">
      <form
        aria-label={t('Filter transactions')}
        onSubmit={handleSubmit(onApply, () => setExpanded(true))}
        className="space-y-3"
        noValidate
      >
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <Field
              label={t('Search description')}
              error={errors.search?.message}
              hideLabel
            >
              <input
                {...register('search')}
                type="search"
                maxLength={500}
                className={inputClass}
                placeholder={t('Search')}
              />
            </Field>
          </div>
          {!expanded && (
            <Button
              variant="primary"
              type="submit"
              aria-label={t('Apply filters')}
              className="size-12 shrink-0 px-0"
            >
              <Search size={19} aria-hidden="true" />
            </Button>
          )}
          <Button
            className="min-h-12 shrink-0 px-3 max-sm:w-12 max-sm:px-0"
            aria-label={t(expanded ? 'Hide filters' : 'More filters')}
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => setExpanded((value) => !value)}
          >
            <SlidersHorizontal size={17} aria-hidden="true" />{' '}
            <span className="hidden sm:inline">
              {t(expanded ? 'Hide filters' : 'More filters')}
            </span>
            <ChevronDown
              size={15}
              className={
                expanded ? 'hidden rotate-180 sm:block' : 'hidden sm:block'
              }
              aria-hidden="true"
            />
          </Button>
        </div>
        {activeCount > 0 && (
          <div className="flex flex-wrap gap-2">
            {(Object.keys(defaultFilters) as (keyof Filters)[])
              .filter((key) => initial[key] !== defaultFilters[key])
              .map((key) => (
                <button
                  key={key}
                  type="button"
                  className="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-full border border-border bg-muted px-3 text-left text-xs font-medium hover:border-primary"
                  aria-label={t('Remove filter: {filter}', {
                    filter: filterLabels[key],
                  })}
                  onClick={() => {
                    const next = { ...initial, [key]: defaultFilters[key] }
                    reset(next)
                    onApply(next)
                  }}
                >
                  <span className="min-w-0 break-all">{filterLabels[key]}</span>
                  <X size={14} className="shrink-0" aria-hidden="true" />
                </button>
              ))}
          </div>
        )}
        <div
          id={detailsId}
          hidden={!expanded}
          className={
            expanded
              ? 'grid gap-3 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-3'
              : 'hidden'
          }
        >
          <Controller
            control={control}
            name="account"
            render={({ field }) => (
              <Field label={t('Account filter')}>
                <select {...field} className={inputClass}>
                  <option value="">{t('All accounts')}</option>
                  <option value="unassigned">{t('Unassigned')}</option>
                  {field.value &&
                    field.value !== 'unassigned' &&
                    !accounts.some((account) => account.id === field.value) && (
                      <option value={field.value}>
                        {t('Financial account')}
                      </option>
                    )}
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} ({account.currency})
                    </option>
                  ))}
                </select>
              </Field>
            )}
          />
          <Field label={t('Transaction type')}>
            <select {...register('kind')} className={inputClass}>
              <option value="">{t('All types')}</option>
              <option value="income">{t('Income')}</option>
              <option value="expense">{t('Expense')}</option>
            </select>
          </Field>
          <Field label={t('Currency')}>
            <select {...register('currency')} className={inputClass}>
              <option value="">{t('All currencies')}</option>
              <option>NIO</option>
              <option>USD</option>
            </select>
          </Field>
          <Field label={t('Category filter')}>
            <select {...register('category')} className={inputClass}>
              <option value="">{t('All categories')}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name} ({kindLabel(category.kind)})
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('From date')} error={errors.from?.message}>
            <input type="date" {...register('from')} className={inputClass} />
          </Field>
          <Field label={t('To date')} error={errors.to?.message}>
            <input type="date" {...register('to')} className={inputClass} />
          </Field>
          <Field label={t('Sort by')}>
            <select {...register('sort')} className={inputClass}>
              <option value="newest">{t('Newest date')}</option>
              <option value="oldest">{t('Oldest date')}</option>
              <option value="highest">{t('Highest amount by currency')}</option>
              <option value="lowest">{t('Lowest amount by currency')}</option>
            </select>
          </Field>
        </div>
        {(expanded || activeCount > 0) && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              onClick={() => {
                reset({ ...defaultFilters })
                onApply({ ...defaultFilters })
              }}
            >
              {t('Clear filters')}
            </Button>
            {expanded && (
              <Button variant="primary" type="submit">
                <Search size={16} aria-hidden="true" /> {t('Apply filters')}
              </Button>
            )}
          </div>
        )}
      </form>
    </Card>
  )
}
