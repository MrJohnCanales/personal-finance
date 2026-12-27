import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '@/App'

beforeEach(() => window.history.replaceState(null, '', '/'))

describe('Application foundation', () => {
  it('renders the dashboard and navigates between feature pages', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(
      screen.getByRole('heading', { name: 'Dashboard' }),
    ).toBeInTheDocument()
    for (const page of ['Transactions', 'Reports', 'Settings']) {
      await user.click(screen.getByRole('link', { name: page }))
      expect(screen.getByRole('heading', { name: page })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: page })).toHaveAttribute(
        'aria-current',
        'page',
      )
    }
  })

  it('persists the theme and restores it on remount', async () => {
    window.history.replaceState(null, '', '/settings')
    const user = userEvent.setup()
    const view = render(<App />)
    await user.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem('personal-finance-theme')).toBe('dark')
    view.unmount()
    render(<App />)
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Light' }))
    expect(document.documentElement).not.toHaveClass('dark')
    await user.click(screen.getByRole('radio', { name: 'System' }))
    expect(localStorage.getItem('personal-finance-theme')).toBe('system')
  })

  it('renders the standalone authentication placeholder', () => {
    window.history.replaceState(null, '', '/login')
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('handles unknown routes', () => {
    window.history.replaceState(null, '', '/missing')
    render(<App />)
    expect(
      screen.getByRole('heading', { name: 'Page not found' }),
    ).toBeInTheDocument()
  })
})
