import { useLocale } from '@/app/locale-context'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Search } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button, Field, inputClass } from '@/components/ui/form-controls'
import {
  defaultFilters,
  filterSchema,
  type Category,
  type Filters,
} from './transaction-domain'

export function TransactionFilters({
  categories,
  onApply,
}: {
  categories: Category[]
  onApply: (values: Filters) => void
}) {
  const { t, kindLabel } = useLocale()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Filters>({
    resolver: zodResolver(filterSchema),
    defaultValues: { ...defaultFilters },
  })
  return (
    <Card>
      <form onSubmit={handleSubmit(onApply)} className="space-y-4" noValidate>
        <h2 className="font-semibold">{t('Filter transactions')}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t('Search description')} error={errors.search?.message}>
            <input
              {...register('search')}
              type="search"
              maxLength={500}
              className={inputClass}
              placeholder={t('Search transactions')}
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
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            onClick={() => {
              reset({ ...defaultFilters })
              onApply({ ...defaultFilters })
            }}
          >
            {t('Clear filters')}
          </Button>
          <Button variant="primary" type="submit">
            <Search size={16} aria-hidden="true" /> {t('Apply filters')}
          </Button>
        </div>
      </form>
    </Card>
  )
}
