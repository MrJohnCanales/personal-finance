import { Ellipsis } from 'lucide-react'
import type { ReactNode } from 'react'

export function ActionMenu({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <details
      className="group relative ml-auto w-fit shrink-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          event.currentTarget.open = false
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.currentTarget.open = false
          event.currentTarget.querySelector('summary')?.focus()
        }
      }}
      onClick={(event) => {
        if (
          event.target instanceof Element &&
          event.target.closest('button:not(:disabled), a')
        ) {
          event.currentTarget.open = false
          event.currentTarget.querySelector('summary')?.focus()
        }
      }}
    >
      <summary
        aria-label={label}
        className="grid size-11 cursor-pointer list-none place-items-center rounded-xl text-muted-foreground hover:bg-muted group-open:bg-muted [&::-webkit-details-marker]:hidden"
      >
        <Ellipsis size={23} aria-hidden="true" />
      </summary>
      <div className="absolute right-0 z-10 mt-1 w-52 max-w-[calc(100vw-2rem)] space-y-1 rounded-xl border border-border bg-card p-1 shadow-lg">
        {children}
      </div>
    </details>
  )
}
