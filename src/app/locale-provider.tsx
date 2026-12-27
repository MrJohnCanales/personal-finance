import { useEffect, useState, type ReactNode } from 'react'
import { isLanguage, translate, type Language } from '@/lib/i18n'
import { LocaleContext } from './locale-context'

const storageKey = 'personal-finance-language'

function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(storageKey)
    if (isLanguage(saved)) return saved
  } catch {
    // Language selection remains available even if storage is disabled.
  }
  return 'en'
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(initialLanguage)
  useEffect(() => {
    document.documentElement.lang = language
    document.title = translate(language, 'Personal Finance')
    try {
      localStorage.setItem(storageKey, language)
    } catch {
      // The in-memory preference remains active.
    }
  }, [language])
  return (
    <LocaleContext.Provider value={{ language, setLanguage }}>
      {children}
    </LocaleContext.Provider>
  )
}
