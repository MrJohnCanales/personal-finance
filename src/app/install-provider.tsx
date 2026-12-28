import { useEffect, useState, type ReactNode } from 'react'
import { InstallContext } from './install-context'

interface InstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function InstallProvider({ children }: { children: ReactNode }) {
  const [installed, setInstalled] = useState(isStandalone)
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null)
  const [installing, setInstalling] = useState(false)

  useEffect(() => {
    const displayMode = window.matchMedia('(display-mode: standalone)')
    const handleDisplayMode = () => setInstalled(isStandalone())
    const handlePrompt = (event: Event) => {
      event.preventDefault()
      setPrompt(event as InstallPromptEvent)
    }
    const handleInstalled = () => {
      setInstalled(true)
      setPrompt(null)
    }
    window.addEventListener('beforeinstallprompt', handlePrompt)
    window.addEventListener('appinstalled', handleInstalled)
    displayMode.addEventListener('change', handleDisplayMode)
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt)
      window.removeEventListener('appinstalled', handleInstalled)
      displayMode.removeEventListener('change', handleDisplayMode)
    }
  }, [])

  async function install() {
    if (!prompt || installing || installed) return
    setInstalling(true)
    setPrompt(null)
    try {
      const result = await prompt.prompt()
      if (result.outcome === 'accepted') setInstalled(true)
    } catch {
      // Browser installation remains available through its own menu.
    } finally {
      setInstalling(false)
    }
  }

  return (
    <InstallContext.Provider
      value={{ installed, canInstall: Boolean(prompt), installing, install }}
    >
      {children}
    </InstallContext.Provider>
  )
}
