import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { useBeforeUnload, useBlocker } from 'react-router'
import { useLocale } from './locale-context'
import { UnsavedChangesContext } from './unsaved-changes-context'
import { useAuth } from '@/features/auth/auth-context'

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const { t } = useLocale()
  const { session } = useAuth()
  const dirtyForms = useRef(new Set<string>())
  const register = useCallback((id: string, dirty: boolean) => {
    if (dirty) dirtyForms.current.add(id)
    else dirtyForms.current.delete(id)
  }, [])
  const shouldBlock = useCallback(
    () => Boolean(session) && dirtyForms.current.size > 0,
    [session],
  )
  const blocker = useBlocker(shouldBlock)
  useBeforeUnload(
    useCallback(
      (event) => {
        if (shouldBlock()) {
          event.preventDefault()
          event.returnValue = ''
        }
      },
      [shouldBlock],
    ),
  )
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (window.confirm(t('Discard unsaved changes?'))) blocker.proceed()
    else blocker.reset()
  }, [blocker, t])
  return (
    <UnsavedChangesContext.Provider value={register}>
      {children}
    </UnsavedChangesContext.Provider>
  )
}
