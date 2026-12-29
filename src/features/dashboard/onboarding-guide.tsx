import { useState } from 'react'
import { Link } from 'react-router'
import { CheckCircle2, Circle, ListChecks } from 'lucide-react'
import { useLocale } from '@/app/locale-context'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/form-controls'
import type { Message } from '@/lib/i18n'

const steps = [
  { id: 'currency', label: 'Set your reporting currency', to: '/settings' },
  {
    id: 'categories',
    label: 'Create your categories',
    to: '/transactions/categories',
  },
  {
    id: 'transaction',
    label: 'Record your first transaction',
    to: '/transactions?new=1&kind=expense',
  },
  { id: 'budget', label: 'Create your first budget', to: '/finances/budgets' },
] as const satisfies readonly { id: string; label: Message; to: string }[]

export function OnboardingGuide({ owner }: { owner: string }) {
  const { t } = useLocale()
  const key = `personal-finance-onboarding:${owner}`
  const [progress, setProgress] = useState<{
    open: boolean
    completed: string[]
  }>(() => {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (
        raw &&
        typeof raw === 'object' &&
        'open' in raw &&
        typeof raw.open === 'boolean' &&
        'completed' in raw &&
        Array.isArray(raw.completed)
      ) {
        const completed = raw.completed
        return {
          open: raw.open,
          completed: steps
            .filter((step) => completed.includes(step.id))
            .map((step) => step.id),
        }
      }
    } catch {
      /* Keep onboarding optional when storage is unavailable. */
    }
    return { open: false, completed: [] }
  })
  function update(next: typeof progress) {
    const updated =
      next.completed.length === steps.length ? { ...next, open: false } : next
    setProgress(updated)
    try {
      localStorage.setItem(key, JSON.stringify(updated))
    } catch {
      /* Keep the in-memory progress. */
    }
  }
  if (progress.completed.length === steps.length) return null
  if (!progress.open)
    return (
      <Button onClick={() => update({ ...progress, open: true })}>
        <ListChecks size={18} aria-hidden="true" />
        {t('Getting started')}
      </Button>
    )
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{t('Getting started')}</h2>
        <Button onClick={() => update({ ...progress, open: false })}>
          {t('Dismiss guide')}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {t(
          'Complete these steps at your own pace. Check off each one when you are ready.',
        )}
      </p>
      <progress
        className="setup-progress h-2 w-full overflow-hidden rounded-full bg-muted"
        max={steps.length + 1}
        value={progress.completed.length + 1}
        aria-label={t('Setup progress')}
      />
      <p className="text-sm font-medium text-primary">
        {t('{done} of {total} steps complete', {
          done: progress.completed.length + 1,
          total: steps.length + 1,
        })}
      </p>
      <ul className="divide-y divide-border">
        <li className="flex min-h-12 items-center gap-3 text-sm">
          <CheckCircle2 size={20} className="text-primary" aria-hidden="true" />
          {t('Create a financial account')}
        </li>
        {steps.map((step) => {
          const checked = progress.completed.includes(step.id)
          return (
            <li key={step.id} className="flex min-h-12 items-center gap-3 py-1">
              <button
                type="button"
                aria-pressed={checked}
                aria-label={t(
                  checked ? 'Mark {step} incomplete' : 'Mark {step} complete',
                  { step: t(step.label) },
                )}
                onClick={() =>
                  update({
                    ...progress,
                    completed: checked
                      ? progress.completed.filter((id) => id !== step.id)
                      : [...progress.completed, step.id],
                  })
                }
                className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-muted"
              >
                {checked ? (
                  <CheckCircle2
                    size={20}
                    className="text-primary"
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    size={20}
                    className="text-muted-foreground"
                    aria-hidden="true"
                  />
                )}
              </button>
              <Link
                to={step.to}
                className="min-w-0 break-words text-sm font-medium text-primary hover:underline"
              >
                {t(step.label)}
              </Link>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
