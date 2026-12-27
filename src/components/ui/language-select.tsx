import { Languages } from 'lucide-react'
import { useLocale } from '@/app/locale-context'
import { isLanguage } from '@/lib/i18n'
import { inputClass } from './form-controls'
import { cn } from '@/lib/utils'

export function LanguageSelect() {
  const { language, setLanguage, t } = useLocale()
  return (
    <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
      <Languages size={18} className="text-primary" aria-hidden="true" />
      <span>{t('Language')}</span>
      <select
        value={language}
        onChange={(event) => {
          if (isLanguage(event.target.value)) setLanguage(event.target.value)
        }}
        className={cn(inputClass, 'w-auto min-w-28')}
      >
        <option value="en" lang="en">
          English
        </option>
        <option value="es" lang="es">
          Español
        </option>
      </select>
    </label>
  )
}
