import { createContext, useContext } from 'react'

export const InstallContext = createContext<{
  installed: boolean
  canInstall: boolean
  installing: boolean
  install: () => Promise<void>
} | null>(null)

export function useInstall() {
  const context = useContext(InstallContext)
  if (!context) throw new Error('InstallProvider is required')
  return context
}
