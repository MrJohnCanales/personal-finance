import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import { AuthContext } from '@/features/auth/auth-context'
import { UndoProvider } from '@/app/undo-provider'
import { undoWindowMs, useUndoActions } from '@/app/undo-context'

const remove = vi.fn()
const restore = vi.fn()
const session = { user: { id: 'owner-a' } } as Session

function Actions() {
  const actions = useUndoActions()!
  return (
    <>
      <button
        onClick={() => actions.scheduleDelete({ key: 'record-a', run: remove })}
      >
        Schedule
      </button>
      <button
        onClick={() => actions.registerUndo({ key: 'record-b', run: restore })}
      >
        Saved edit
      </button>
    </>
  )
}

function view(current: Session | null = session) {
  return (
    <AuthContext.Provider
      value={{ session: current, configured: true, loading: false }}
    >
      <UndoProvider>
        <Actions />
      </UndoProvider>
    </AuthContext.Provider>
  )
}

describe('Undo action window', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    remove.mockReset().mockResolvedValue(undefined)
    restore.mockReset().mockResolvedValue(undefined)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('cancels a confirmed deletion without issuing a database operation', async () => {
    render(view())
    fireEvent.click(screen.getByRole('button', { name: 'Schedule' }))
    expect(remove).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(screen.getByText('Deletion cancelled.')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(undoWindowMs))
    expect(remove).not.toHaveBeenCalled()
  })

  it('commits at the deadline or on explicit delete now', async () => {
    render(view())
    fireEvent.click(screen.getByRole('button', { name: 'Schedule' }))
    await act(() => vi.advanceTimersByTimeAsync(undoWindowMs - 1))
    expect(remove).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(remove).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Record deleted.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Schedule' }))
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Delete now' })),
    )
    expect(remove).toHaveBeenCalledTimes(2)
  })

  it('runs a saved edit undo only on request and discards expired undo actions', async () => {
    render(view())
    fireEvent.click(screen.getByRole('button', { name: 'Saved edit' }))
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Undo' })),
    )
    expect(restore).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Changes undone.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Saved edit' }))
    await act(() => vi.advanceTimersByTimeAsync(undoWindowMs))
    expect(
      screen.queryByRole('button', { name: 'Undo' }),
    ).not.toBeInTheDocument()
    expect(restore).toHaveBeenCalledTimes(1)
  })

  it('cancels pending deletion and clears undo on account change', async () => {
    const page = render(view())
    fireEvent.click(screen.getByRole('button', { name: 'Schedule' }))
    fireEvent.click(screen.getByRole('button', { name: 'Saved edit' }))
    page.rerender(view(null))
    await act(() => vi.advanceTimersByTimeAsync(undoWindowMs))
    expect(remove).not.toHaveBeenCalled()
    expect(restore).not.toHaveBeenCalled()
    expect(
      screen.queryByRole('button', { name: 'Undo' }),
    ).not.toBeInTheDocument()
  })

  it('reports failed operations and permits an explicit retry', async () => {
    restore.mockRejectedValueOnce(new Error('Unable to undo changes.'))
    render(view())
    fireEvent.click(screen.getByRole('button', { name: 'Saved edit' }))
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Undo' })),
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to undo changes.',
    )
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Retry' })),
    )
    expect(restore).toHaveBeenCalledTimes(2)
  })
})
