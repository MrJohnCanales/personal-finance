import { useId, useState } from 'react'
import { ArrowDown, ArrowUp, Settings2 } from 'lucide-react'
import { useLocale } from '@/app/locale-context'
import { Button } from '@/components/ui/form-controls'
import { Modal } from '@/components/ui/modal'
import {
  dashboardSections,
  defaultDashboardLayout,
  type DashboardLayout,
} from './dashboard-preferences'

export function DashboardCustomizer({
  layout,
  onChange,
}: {
  layout: DashboardLayout
  onChange: (layout: DashboardLayout) => void
}) {
  const { t } = useLocale()
  const [open, setOpen] = useState(false)
  const title = useId()
  function move(index: number, offset: number) {
    const next = [...layout]
    const destination = index + offset
    if (destination < 0 || destination >= next.length) return
    ;[next[index], next[destination]] = [next[destination], next[index]]
    onChange(next)
  }
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Settings2 size={18} aria-hidden="true" />
        {t('Customize dashboard')}
      </Button>
      {open && (
        <Modal
          aria-labelledby={title}
          onDismiss={() => setOpen(false)}
          className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-2xl p-4 shadow-xl sm:p-6"
        >
          <h2 id={title} className="text-xl font-semibold">
            {t('Customize dashboard')}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t(
              'Choose the sections you want to see and arrange them in your preferred order.',
            )}
          </p>
          <ul className="my-4 divide-y divide-border">
            {layout.map((item, index) => {
              const label = t(
                dashboardSections.find((section) => section.id === item.id)!
                  .label,
              )
              return (
                <li key={item.id} className="flex items-center gap-1 py-2">
                  <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={item.visible}
                      onChange={(event) =>
                        onChange(
                          layout.map((section) =>
                            section.id === item.id
                              ? { ...section, visible: event.target.checked }
                              : section,
                          ),
                        )
                      }
                      className="size-5 shrink-0 accent-primary"
                    />
                    <span className="break-words">{label}</span>
                  </label>
                  <Button
                    disabled={index === 0}
                    aria-label={t('Move {section} up', { section: label })}
                    onClick={() => move(index, -1)}
                    className="size-11 shrink-0 px-0"
                  >
                    <ArrowUp size={17} aria-hidden="true" />
                  </Button>
                  <Button
                    disabled={index === layout.length - 1}
                    aria-label={t('Move {section} down', { section: label })}
                    onClick={() => move(index, 1)}
                    className="size-11 shrink-0 px-0"
                  >
                    <ArrowDown size={17} aria-hidden="true" />
                  </Button>
                </li>
              )
            })}
          </ul>
          <div className="flex flex-wrap justify-between gap-2">
            <Button onClick={() => onChange(defaultDashboardLayout)}>
              {t('Reset dashboard')}
            </Button>
            <Button variant="primary" onClick={() => setOpen(false)}>
              {t('Done')}
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}
