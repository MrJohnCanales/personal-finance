import { useLocale } from '@/app/locale-context'
import { useId, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Search, SlidersHorizontal, ChevronDown } from 'lucide-react'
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
  const { t, kindLabel, number } = useLocale()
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
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<Filters>({
    resolver: zodResolver(filterSchema),
    defaultValues: initial,
  })
  return (
    <Card>
      <form
        onSubmit={handleSubmit(onApply, () => setExpanded(true))}
        className="space-y-3"
        noValidate
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <h2 className="font-semibold">{t('Filter transactions')}</h2>
            {activeCount > 0 && (
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                {activeCount === 1
                  ? t('1 active filter')
                  : t('{count} active filters', { count: number(activeCount) })}
              </span>
            )}
          </div>
          <Button
            className="shrink-0 px-3"
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => setExpanded((value) => !value)}
          >
            <SlidersHorizontal size={17} aria-hidden="true" />{' '}
            {t(expanded ? 'Hide filters' : 'More filters')}
            <ChevronDown
              size={15}
              className={expanded ? 'rotate-180' : ''}
              aria-hidden="true"
            />
          </Button>
        </div>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Field
              label={t('Search description')}
              error={errors.search?.message}
            >
              <input
                {...register('search')}
                type="search"
                maxLength={500}
                className={inputClass}
                placeholder={t('Search transactions')}
              />
            </Field>
          </div>
          {!expanded && (
            <Button
              variant="primary"
              type="submit"
              aria-label={t('Apply filters')}
              className="shrink-0 px-3"
            >
              <Search size={18} aria-hidden="true" />
              <span className="hidden sm:inline">{t('Apply filters')}</span>
            </Button>
          )}
        </div>
        <div
          id={detailsId}
          hidden={!expanded}
          className={
            expanded
              ? 'grid gap-3 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-3'
              : 'hidden'
          }
        >
          <Field label={t('Account filter')}>
            <Controller
              control={control}
              name="account"
              render={({ field }) => (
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
              )}
            />
          </Field>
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
        {(expanded || activeCount > 0 || isDirty) && (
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
