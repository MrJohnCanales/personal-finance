import { Ellipsis } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function ActionMenu({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [above, setAbove] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const dismissOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', dismissOutside)
    return () => document.removeEventListener('pointerdown', dismissOutside)
  }, [open])

  return (
    <div
      ref={container}
      className="relative ml-auto w-fit shrink-0"
      onKeyDown={(event) => {
        if (event.key === 'Tab' && open) {
          requestAnimationFrame(() => {
            if (!container.current?.contains(document.activeElement))
              setOpen(false)
          })
        }
        if (event.key === 'Escape' && open) {
          event.stopPropagation()
          setOpen(false)
          trigger.current?.focus()
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={menuId}
        className={cn(
          'grid size-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted',
          open && 'bg-muted',
        )}
        onClick={() => {
          if (!open) {
            const bounds = trigger.current?.getBoundingClientRect()
            if (bounds) {
              const viewportHeight =
                window.visualViewport?.height ?? window.innerHeight
              setAbove(
                viewportHeight - bounds.bottom <
                  (menu.current?.scrollHeight || 160) &&
                  bounds.top > viewportHeight - bounds.bottom,
              )
            }
          }
          setOpen(!open)
        }}
      >
        <Ellipsis size={23} aria-hidden="true" />
      </button>
      <div
        ref={menu}
        id={menuId}
        hidden={!open}
        className={cn(
          'absolute right-0 z-30 w-52 max-w-[calc(100vw-2rem)] space-y-1 rounded-xl border border-border bg-card p-1 shadow-lg',
          above ? 'bottom-full mb-1' : 'top-full mt-1',
        )}
        onClick={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest('button:not(:disabled), a')
          ) {
            setOpen(false)
            if (event.detail === 0) trigger.current?.focus()
          }
        }}
      >
        {children}
      </div>
    </div>
  )
}
