import { Languages } from 'lucide-react'
import { useId } from 'react'
import { useLocale } from '@/app/locale-context'
import { isLanguage } from '@/lib/i18n'
import { inputClass } from './form-controls'
import { cn } from '@/lib/utils'

export function LanguageSelect({ hideLabel = false }: { hideLabel?: boolean }) {
  const { language, setLanguage, t } = useLocale()
  const id = useId()
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
      {!hideLabel && (
        <Languages size={18} className="text-primary" aria-hidden="true" />
      )}
      <label htmlFor={id} className={hideLabel ? 'sr-only' : undefined}>
        {t('Language')}
      </label>
      <select
        id={id}
        value={language}
        onChange={(event) => {
          if (isLanguage(event.target.value)) setLanguage(event.target.value)
        }}
        className={cn(inputClass, !hideLabel && 'w-auto min-w-28')}
      >
        <option value="en" lang="en">
          English
        </option>
        <option value="es" lang="es">
          Español
        </option>
      </select>
    </div>
  )
}
