import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { InstallProvider } from '@/app/install-provider'
import { LocaleProvider } from '@/app/locale-provider'
import { InstallPanel } from '@/features/settings/install-panel'

function renderPanel() {
  return render(
    <InstallProvider>
      <LocaleProvider>
        <InstallPanel />
      </LocaleProvider>
    </InstallProvider>,
  )
}

function offerInstall(outcome: 'accepted' | 'dismissed') {
  const prompt = vi.fn().mockResolvedValue({ outcome })
  const event = Object.assign(
    new Event('beforeinstallprompt', { cancelable: true }),
    { prompt },
  )
  act(() => window.dispatchEvent(event))
  expect(event.defaultPrevented).toBe(true)
  return prompt
}

describe('PWA installation', () => {
  it('provides localized browser instructions when a native prompt is unavailable', () => {
    localStorage.setItem('personal-finance-language', 'es')
    renderPanel()
    expect(
      screen.getByRole('heading', { name: 'Instalar aplicación' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Añadir a pantalla de inicio/)).toBeInTheDocument()
    expect(
      screen.getByText(/Se requiere conexión a internet/),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('uses the native install prompt once and falls back to instructions after dismissal', async () => {
    const user = userEvent.setup()
    renderPanel()
    const prompt = offerInstall('dismissed')
    await user.click(screen.getByRole('button', { name: 'Install app' }))
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(await screen.findByText(/Use your browser menu/)).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows installation status following acceptance or a browser installation event', async () => {
    const user = userEvent.setup()
    const view = renderPanel()
    offerInstall('accepted')
    await user.click(screen.getByRole('button', { name: 'Install app' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'The app is installed.',
    )
    view.unmount()
    renderPanel()
    act(() => window.dispatchEvent(new Event('appinstalled')))
    expect(screen.getByRole('status')).toHaveTextContent(
      'The app is installed.',
    )
  })
})
