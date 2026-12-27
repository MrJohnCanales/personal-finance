import { useLocale } from '@/app/locale-context'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router'
import { Plus, Pencil, Trash2, ArrowLeft } from 'lucide-react'
import { useAuth } from '@/features/auth/auth-context'
import { Card } from '@/components/ui/card'
import {
  Button,
  ErrorNotice,
  Field,
  inputClass,
} from '@/components/ui/form-controls'
import { PageHeading } from '@/components/layout/page-heading'
import {
  categorySchema,
  kinds,
  type Category,
  type CategoryValues,
} from '@/features/transactions/transaction-domain'
import {
  categoryKey,
  deleteCategory,
  listCategories,
  saveCategory,
  transactionKey,
} from '@/features/transactions/transaction-data'

function CategoryForm({
  owner,
  category,
  onClose,
}: {
  owner: string
  category?: Category
  onClose: () => void
}) {
  const { t } = useLocale()
  const queryClient = useQueryClient()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CategoryValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: category?.name ?? '',
      kind: category?.kind ?? 'expense',
    },
  })
  const save = useMutation({
    mutationFn: (values: CategoryValues) =>
      saveCategory(owner, values, category?.id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: categoryKey(owner) }),
        queryClient.invalidateQueries({ queryKey: transactionKey(owner) }),
      ])
      onClose()
    },
  })
  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">
        {category ? t('Edit category') : t('New category')}
      </h2>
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
              aria-invalid={Boolean(errors.name)}
            />
          </Field>
          <Field label={t('Type')} error={errors.kind?.message}>
            <select {...register('kind')} className={inputClass}>
              <option value="expense">{t('Expense')}</option>
              <option value="income">{t('Income')}</option>
            </select>
          </Field>
        </fieldset>
        {save.isError && <ErrorNotice message={save.error.message} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose} disabled={save.isPending}>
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

function CategoryManager({ owner }: { owner: string }) {
  const { t, number } = useLocale()
  const queryClient = useQueryClient()
  const categories = useQuery({
    queryKey: categoryKey(owner),
    queryFn: ({ signal }) => listCategories(owner, signal),
  })
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Category | null>(null)
  const remove = useMutation({
    mutationFn: (id: string) => deleteCategory(owner, id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: categoryKey(owner) })
      setDeleting(null)
    },
  })
  return (
    <div className="space-y-5">
      <Link
        to="/transactions"
        className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
      >
        <ArrowLeft size={18} aria-hidden="true" /> {t('Transactions')}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeading
          title={t('Categories')}
          description={t('Organize your income and expenses.')}
        />
        <Button
          variant="primary"
          onClick={() => {
            setEditing('new')
            setDeleting(null)
          }}
          disabled={editing !== null || deleting !== null}
        >
          <Plus size={18} aria-hidden="true" /> {t('New category')}
        </Button>
      </div>
      {editing && (
        <CategoryForm
          key={editing === 'new' ? 'new' : editing.id}
          owner={owner}
          category={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <Card className="space-y-3 border-destructive/40">
          <h2 className="font-semibold">{t('Delete category?')}</h2>
          <p className="break-words text-sm text-muted-foreground">
            {t(
              'Delete “{name}”? Categories used by transactions cannot be deleted.',
              { name: deleting.name },
            )}
          </p>
          {remove.isError && <ErrorNotice message={remove.error.message} />}
          <div className="flex flex-wrap gap-2">
            <Button
              autoFocus
              disabled={remove.isPending}
              onClick={() => setDeleting(null)}
            >
              {t('Cancel')}
            </Button>
            <Button
              disabled={remove.isPending}
              variant="danger"
              onClick={() => remove.mutate(deleting.id)}
            >
              {remove.isPending ? t('Deleting...') : t('Confirm delete')}
            </Button>
          </div>
        </Card>
      )}
      {categories.isPending ? (
        <Card role="status">{t('Loading categories...')}</Card>
      ) : categories.isError ? (
        <ErrorNotice
          message={categories.error.message}
          retry={() => void categories.refetch()}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {kinds.map((kind) => {
            const rows = categories.data.filter(
              (category) => category.kind === kind,
            )
            return (
              <Card key={kind} className="space-y-3">
                <h2 className="font-semibold">
                  {t(
                    kind === 'income'
                      ? 'Income categories'
                      : 'Expense categories',
                  )}{' '}
                  <span className="text-sm font-normal text-muted-foreground">
                    ({number(rows.length)})
                  </span>
                </h2>
                {rows.length ? (
                  <ul className="divide-y divide-border">
                    {rows.map((category) => (
                      <li
                        key={category.id}
                        className="flex items-center justify-between gap-2 py-2"
                      >
                        <span className="min-w-0 break-words text-sm">
                          {category.name}
                        </span>
                        <div className="flex shrink-0 gap-1">
                          <Button
                            className="px-2"
                            aria-label={t('Edit {name}', {
                              name: category.name,
                            })}
                            disabled={editing !== null || deleting !== null}
                            onClick={() => setEditing(category)}
                          >
                            <Pencil size={16} aria-hidden="true" />
                          </Button>
                          <Button
                            className="px-2"
                            variant="danger"
                            aria-label={t('Delete {name}', {
                              name: category.name,
                            })}
                            disabled={editing !== null || deleting !== null}
                            onClick={() => {
                              remove.reset()
                              setDeleting(category)
                            }}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-6 text-sm text-muted-foreground">
                    {t(
                      kind === 'income'
                        ? 'No income categories yet.'
                        : 'No expense categories yet.',
                    )}
                  </p>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function CategoriesPage() {
  const { session } = useAuth()
  return session ? (
    <CategoryManager key={session.user.id} owner={session.user.id} />
  ) : null
}
