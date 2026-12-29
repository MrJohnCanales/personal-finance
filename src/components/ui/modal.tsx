import { useLayoutEffect, useRef, type ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Modal({
  className,
  onDismiss,
  dismissOnBackdrop = false,
  children,
  ...props
}: Omit<ComponentProps<'dialog'>, 'open' | 'onCancel' | 'onClick'> & {
  onDismiss: () => void
  dismissOnBackdrop?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const overflow = document.body.style.overflow
    dialog.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      if (dialog.open) dialog.close()
      document.body.style.overflow = overflow
    }
  }, [])

  return (
    <dialog
      {...props}
      ref={ref}
      className={cn(
        'modal-enter border-0 bg-card text-card-foreground backdrop:bg-black/45',
        className,
      )}
      onCancel={(event) => {
        event.preventDefault()
        onDismiss()
      }}
      onClick={(event) => {
        if (dismissOnBackdrop && event.target === event.currentTarget)
          onDismiss()
      }}
    >
      {children}
    </dialog>
  )
}
