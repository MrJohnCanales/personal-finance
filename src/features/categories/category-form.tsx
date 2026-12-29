import { useLocale } from '@/app/locale-context'
import { useUnsavedChanges } from '@/app/unsaved-changes-context'
import { useRecordUndo } from '@/app/use-record-undo'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Card } from '@/components/ui/card'
import {
  Button,
  ErrorNotice,
  Field,
  inputClass,
} from '@/components/ui/form-controls'
import {
  categorySchema,
  type Category,
  type CategoryValues,
} from '@/features/transactions/transaction-domain'
import {
  categoryKey,
  saveCategory,
  transactionKey,
} from '@/features/transactions/transaction-data'

export function CategoryForm({
  owner,
  category,
  fixedKind,
  onClose,
  onSaved,
}: {
  owner: string
  category?: Category
  fixedKind?: Category['kind']
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const { t, kindLabel } = useLocale()
  const queryClient = useQueryClient()
  const { register: registerUndo } = useRecordUndo(owner)
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<CategoryValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: category?.name ?? '',
      kind: category?.kind ?? fixedKind ?? 'expense',
    },
  })
  const { allowLeave, confirmDiscard } = useUnsavedChanges(isDirty)
  const save = useMutation({
    mutationFn: (values: CategoryValues) =>
      saveCategory(
        owner,
        values,
        category?.id,
        ...(category && registerUndo ? ([registerUndo] as const) : []),
      ),
    onSuccess: async (id) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: categoryKey(owner) }),
        queryClient.invalidateQueries({ queryKey: transactionKey(owner) }),
      ])
      onSaved?.(id)
      allowLeave()
      onClose()
    },
  })
  const Heading = fixedKind ? 'h3' : 'h2'

  return (
    <Card
      className={`space-y-4 ${fixedKind ? 'border-primary/40 bg-muted/40' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading className="text-lg font-semibold">
          {category ? t('Edit category') : t('New category')}
        </Heading>
        {fixedKind && (
          <span className="rounded-full bg-card px-3 py-1 text-xs font-semibold text-primary">
            {kindLabel(fixedKind)}
          </span>
        )}
      </div>
      <form
        className="space-y-4"
        onSubmit={handleSubmit((values) => save.mutate(values))}
        noValidate
      >
        <fieldset
          disabled={save.isPending}
          className="grid gap-4 sm:grid-cols-2"
        >
          <Field label={t('Category name')} error={errors.name?.message}>
            <input
              {...register('name')}
              className={inputClass}
              maxLength={80}
              autoFocus
            />
          </Field>
          {fixedKind ? (
            <input type="hidden" {...register('kind')} />
          ) : (
            <Field label={t('Type')} error={errors.kind?.message}>
              <select {...register('kind')} className={inputClass}>
                <option value="expense">{t('Expense')}</option>
                <option value="income">{t('Income')}</option>
              </select>
            </Field>
          )}
        </fieldset>
        {save.isError && <ErrorNotice message={save.error.message} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            onClick={() => {
              if (confirmDiscard()) onClose()
            }}
            disabled={save.isPending}
          >
            {t('Cancel')}
          </Button>
          <Button variant="primary" type="submit" disabled={save.isPending}>
            {save.isPending ? t('Saving...') : t('Save category')}
          </Button>
        </div>
      </form>
    </Card>
  )
}
