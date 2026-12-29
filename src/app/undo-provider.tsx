import { useEffect, useRef, useState, type ReactNode } from 'react'
import { RotateCcw, X } from 'lucide-react'
import { useAuth } from '@/features/auth/auth-context'
import { useLocale } from './locale-context'
import { UndoContext, undoWindowMs, type UndoOperation } from './undo-context'
import { Button } from '@/components/ui/form-controls'
import type { Message } from '@/lib/i18n'

type Job = UndoOperation & {
  kind: 'delete' | 'edit'
  status: 'waiting' | 'running' | 'failed' | 'done'
  timer?: ReturnType<typeof setTimeout>
  message?: Message
  error?: string
}

function UndoScope({ children }: { children: ReactNode }) {
  const { t, error, date } = useLocale()
  const jobsRef = useRef(new Map<string, Job>())
  const active = useRef(true)
  const [jobs, setJobs] = useState<Job[]>([])
  const publish = () => {
    if (active.current) setJobs([...jobsRef.current.values()])
  }
  useEffect(() => {
    active.current = true
    const current = jobsRef.current
    return () => {
      active.current = false
      for (const job of current.values()) clearTimeout(job.timer)
      current.clear()
    }
  }, [])
  function dismiss(key: string) {
    clearTimeout(jobsRef.current.get(key)?.timer)
    jobsRef.current.delete(key)
    publish()
  }
  function finish(job: Job, message: Message) {
    const done: Job = {
      ...job,
      status: 'done',
      message,
      timer: setTimeout(() => dismiss(job.key), 4000),
    }
    jobsRef.current.set(job.key, done)
    publish()
  }
  async function execute(key: string) {
    const job = jobsRef.current.get(key)
    if (
      !active.current ||
      !job ||
      (job.status !== 'waiting' && job.status !== 'failed')
    )
      return
    clearTimeout(job.timer)
    jobsRef.current.set(key, { ...job, status: 'running' })
    publish()
    try {
      await job.run()
      if (active.current)
        finish(
          job,
          job.kind === 'delete' ? 'Record deleted.' : 'Changes undone.',
        )
    } catch (cause) {
      if (active.current) {
        jobsRef.current.set(key, {
          ...job,
          status: 'failed',
          error:
            cause instanceof Error
              ? cause.message
              : 'Something went wrong. Please try again.',
        })
        publish()
      }
    }
  }
  function enqueue(operation: UndoOperation, kind: Job['kind']) {
    if (!active.current) return false
    const previous = jobsRef.current.get(operation.key)
    if (previous?.status === 'running') return false
    if (
      kind === 'delete' &&
      previous?.kind === 'delete' &&
      previous.status === 'waiting'
    )
      return true
    clearTimeout(previous?.timer)
    const job: Job = {
      ...operation,
      kind,
      status: 'waiting',
      timer: setTimeout(
        () =>
          kind === 'delete'
            ? void execute(operation.key)
            : dismiss(operation.key),
        undoWindowMs,
      ),
    }
    jobsRef.current.set(operation.key, job)
    publish()
    return true
  }
  function undo(job: Job) {
    if (jobsRef.current.get(job.key)?.status !== 'waiting') return
    if (job.kind === 'edit') {
      void execute(job.key)
      return
    }
    clearTimeout(job.timer)
    finish(job, 'Deletion cancelled.')
  }
  return (
    <UndoContext.Provider
      value={{
        scheduleDelete: (operation) => enqueue(operation, 'delete'),
        registerUndo: (operation) => {
          enqueue(operation, 'edit')
        },
      }}
    >
      {children}
      {jobs.length > 0 && (
        <aside
          aria-label={t('Recent actions')}
          className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 flex max-h-[45dvh] flex-col gap-2 overflow-y-auto md:inset-x-auto md:right-6 md:bottom-6 md:w-96"
        >
          {jobs.map((job) => (
            <div
              key={job.key}
              className="feedback-enter rounded-xl border border-border bg-card p-3 shadow-lg"
            >
              {job.label && (
                <p
                  id={`undo-${job.key}`}
                  className="mb-1 truncate text-xs text-muted-foreground"
                >
                  {t(job.label)}
                  {job.detail
                    ? ` · ${job.detail}`
                    : job.date
                      ? ` · ${date(job.date)}`
                      : ''}
                </p>
              )}
              <div
                role={job.status === 'failed' ? 'alert' : 'status'}
                className="text-sm font-medium"
              >
                {job.status === 'waiting'
                  ? t(
                      job.kind === 'delete'
                        ? 'Deletion pending. Undo within 15 seconds.'
                        : 'Changes saved. Undo within 15 seconds.',
                    )
                  : job.status === 'running'
                    ? t(
                        job.kind === 'delete'
                          ? 'Deleting...'
                          : 'Undoing changes...',
                      )
                    : job.status === 'done' && job.message
                      ? t(job.message)
                      : error(
                          job.error ??
                            'Something went wrong. Please try again.',
                        )}
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                {job.status === 'waiting' && (
                  <>
                    <Button
                      aria-describedby={
                        job.label ? `undo-${job.key}` : undefined
                      }
                      onClick={() => undo(job)}
                    >
                      <RotateCcw size={16} aria-hidden="true" />
                      {t('Undo')}
                    </Button>
                    {job.kind === 'delete' && (
                      <Button
                        aria-describedby={
                          job.label ? `undo-${job.key}` : undefined
                        }
                        variant="danger"
                        onClick={() => void execute(job.key)}
                      >
                        {t('Delete now')}
                      </Button>
                    )}
                  </>
                )}
                {job.status === 'failed' && (
                  <>
                    {job.error !==
                      'This record changed after saving. Undo is unavailable.' && (
                      <Button onClick={() => void execute(job.key)}>
                        {t('Retry')}
                      </Button>
                    )}
                    <Button
                      aria-label={t('Dismiss notification')}
                      onClick={() => dismiss(job.key)}
                    >
                      <X size={18} aria-hidden="true" />
                    </Button>
                  </>
                )}
                {job.status === 'done' && (
                  <Button
                    aria-label={t('Dismiss notification')}
                    onClick={() => dismiss(job.key)}
                  >
                    <X size={18} aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </aside>
      )}
    </UndoContext.Provider>
  )
}

export function UndoProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  return (
    <UndoScope key={session?.user.id ?? 'signed-out'}>{children}</UndoScope>
  )
}
