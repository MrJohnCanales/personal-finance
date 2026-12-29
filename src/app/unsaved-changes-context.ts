import { createContext, useContext, useEffect, useId } from 'react'
import { useLocale } from './locale-context'

export const UnsavedChangesContext = createContext<
  ((id: string, dirty: boolean) => void) | null
>(null)

export function useUnsavedChanges(dirty: boolean) {
  const { t } = useLocale()
  const register = useContext(UnsavedChangesContext)
  const id = useId()
  useEffect(() => {
    register?.(id, dirty)
    return () => register?.(id, false)
  }, [register, id, dirty])

  const allowLeave = () => register?.(id, false)
  const confirmDiscard = () => {
    if (dirty && !window.confirm(t('Discard unsaved changes?'))) return false
    allowLeave()
    return true
  }

  return { allowLeave, confirmDiscard }
}
