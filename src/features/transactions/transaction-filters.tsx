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
        <h2 className="font-semibold">Filter transactions</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Search description" error={errors.search?.message}>
            <input
              {...register('search')}
              type="search"
              maxLength={500}
              className={inputClass}
              placeholder="Search transactions"
            />
          </Field>
          <Field label="Transaction type">
            <select {...register('kind')} className={inputClass}>
              <option value="">All types</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
          </Field>
          <Field label="Currency">
            <select {...register('currency')} className={inputClass}>
              <option value="">All currencies</option>
              <option>NIO</option>
              <option>USD</option>
            </select>
          </Field>
          <Field label="Category filter">
            <select {...register('category')} className={inputClass}>
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name} ({category.kind})
                </option>
              ))}
            </select>
          </Field>
          <Field label="From date" error={errors.from?.message}>
            <input type="date" {...register('from')} className={inputClass} />
          </Field>
          <Field label="To date" error={errors.to?.message}>
            <input type="date" {...register('to')} className={inputClass} />
          </Field>
          <Field label="Sort by">
            <select {...register('sort')} className={inputClass}>
              <option value="newest">Newest date</option>
              <option value="oldest">Oldest date</option>
              <option value="highest">Highest amount by currency</option>
              <option value="lowest">Lowest amount by currency</option>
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
            Clear filters
          </Button>
          <Button variant="primary" type="submit">
            <Search size={16} aria-hidden="true" /> Apply filters
          </Button>
        </div>
      </form>
    </Card>
  )
}
