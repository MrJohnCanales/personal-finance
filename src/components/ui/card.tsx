import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card"
      className={cn(
        'min-w-0 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-xs sm:p-6',
        className,
      )}
      {...props}
    />
  )
}
