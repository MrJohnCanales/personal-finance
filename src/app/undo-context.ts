import { createContext, useContext } from 'react'
import type { Message } from '@/lib/i18n'

export const undoWindowMs = 15_000

export type UndoOperation = {
  key: string
  label?: Message
  detail?: string
  date?: string
  run: () => Promise<void>
}
export type RegisterUndo = (operation: UndoOperation) => void

export const UndoContext = createContext<{
  scheduleDelete: (operation: UndoOperation) => boolean
  registerUndo: RegisterUndo
} | null>(null)

export const useUndoActions = () => useContext(UndoContext)
