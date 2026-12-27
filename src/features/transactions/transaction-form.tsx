import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router'
import { Card } from '@/components/ui/card'
import {
  Button,
  ErrorNotice,
  Field,
  inputClass,
} from '@/components/ui/form-controls'
import {
  currencies,
  decimalAmount,
  localToday,
  transactionSchema,
  type Category,
  type Transaction,
  type TransactionValues,
} from './transaction-domain'
import { saveTransaction, transactionKey } from './transaction-data'

export function TransactionForm({
  owner,
  categories,
  transaction,
  onClose,
}: {
  owner: string
  categories: Category[]
  transaction?: Transaction
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const {
    register,
    control,
    setValue,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<TransactionValues>({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      kind: transaction?.kind ?? 'expense',
      category_id: transaction?.category_id ?? '',
      amount: transaction ? decimalAmount(transaction.amount_minor) : '',
      currency: transaction?.currency ?? 'NIO',
      description: transaction?.description ?? '',
      transaction_date: transaction?.transaction_date ?? localToday(),
    },
  })
  const kind = useWatch({ control, name: 'kind' })
  const matching = categories.filter((category) => category.kind === kind)
  const save = useMutation({
    mutationFn: (values: TransactionValues) =>
      saveTransaction(owner, values, transaction?.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: transactionKey(owner) })
      onClose()
    },
  })
  const submit = handleSubmit((values) => {
    if (
      !categories.some(
        (category) =>
          category.id === values.category_id && category.kind === values.kind,
      )
    ) {
      setError('category_id', {
        message: 'Select a category matching the transaction type.',
      })
      return
    }
    save.mutate(values)
  })
  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">
        {transaction ? 'Edit transaction' : 'New transaction'}
      </h2>
      <form onSubmit={submit} noValidate className="space-y-4">
        <fieldset
          disabled={save.isPending}
          className="grid gap-4 sm:grid-cols-2"
        >
          <Field label="Type" error={errors.kind?.message}>
            <select
              {...register('kind', {
                onChange: () =>
                  setValue('category_id', '', { shouldValidate: false }),
              })}
              className={inputClass}
              autoFocus
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </Field>
          <div className="space-y-1.5">
            <Field label="Category" error={errors.category_id?.message}>
              <select
                {...register('category_id')}
                className={inputClass}
                aria-invalid={Boolean(errors.category_id)}
              >
                <option value="">Select category</option>
                {matching.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </Field>
            {!matching.length && (
              <Link
                to="/transactions/categories"
                className="block text-xs text-primary underline"
              >
                Create an {kind} category
              </Link>
            )}
          </div>
          <Field label="Amount" error={errors.amount?.message}>
            <input
              {...register('amount')}
              className={inputClass}
              inputMode="decimal"
              placeholder="0.00"
              aria-invalid={Boolean(errors.amount)}
            />
          </Field>
          <Field label="Currency" error={errors.currency?.message}>
            <select {...register('currency')} className={inputClass}>
              {currencies.map((currency) => (
                <option key={currency}>{currency}</option>
              ))}
            </select>
          </Field>
          <Field label="Date" error={errors.transaction_date?.message}>
            <input
              type="date"
              {...register('transaction_date')}
              className={inputClass}
              aria-invalid={Boolean(errors.transaction_date)}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field
              label="Description (optional)"
              error={errors.description?.message}
            >
              <textarea
                {...register('description')}
                className={inputClass}
                maxLength={500}
                rows={3}
              />
            </Field>
          </div>
        </fieldset>
        {save.isError && <ErrorNotice message={save.error.message} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            disabled={save.isPending || !matching.length}
          >
            {save.isPending ? 'Saving...' : 'Save transaction'}
          </Button>
        </div>
      </form>
    </Card>
  )
}
