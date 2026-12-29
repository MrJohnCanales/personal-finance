import { Card } from './card'
import { cn } from '@/lib/utils'

export function LoadingSkeleton({
  label,
  kind = 'cards',
}: {
  label: string
  kind?: 'cards' | 'list' | 'chart'
}) {
  if (kind === 'list') {
    return (
      <div role="status" aria-label={label} className="divide-y divide-border">
        <span className="sr-only">{label}</span>
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            aria-hidden="true"
            className="flex items-center gap-3 py-3 motion-safe:animate-pulse"
          >
            <div className="size-9 shrink-0 rounded-lg bg-muted" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-3 w-2/3 rounded bg-muted" />
              <div className="h-2 w-1/2 rounded bg-muted" />
            </div>
            <div className="h-3 w-16 shrink-0 rounded bg-muted" />
          </div>
        ))}
      </div>
    )
  }
  return (
    <div
      role="status"
      aria-label={label}
      className={kind === 'cards' ? 'grid gap-3 sm:grid-cols-2' : 'space-y-3'}
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: kind === 'cards' ? 2 : 1 }, (_, index) => (
        <Card
          key={index}
          aria-hidden="true"
          className="space-y-3 motion-safe:animate-pulse"
        >
          <div className="h-3 w-2/5 rounded bg-muted" />
          <div
            className={cn(
              'w-full rounded-lg bg-muted',
              kind === 'chart' ? 'h-52' : 'h-9 w-3/5',
            )}
          />
          {kind === 'cards' && <div className="h-3 w-4/5 rounded bg-muted" />}
        </Card>
      ))}
    </div>
  )
}
