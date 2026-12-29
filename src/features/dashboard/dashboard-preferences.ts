import { useState } from 'react'
import { z } from 'zod'
import type { Message } from '@/lib/i18n'

export const dashboardSections = [
  { id: 'balances', label: 'Account balances and savings' },
  { id: 'cash-flow', label: 'Income vs expenses' },
  { id: 'recent', label: 'Recent transactions' },
  { id: 'budgets', label: 'Monthly budgets' },
  { id: 'goals', label: 'Savings goals' },
  { id: 'charts', label: 'Financial activity' },
] as const satisfies readonly { id: string; label: Message }[]

export type DashboardSection = (typeof dashboardSections)[number]['id']
const sectionIds = dashboardSections.map((section) => section.id)
const sectionSchema = z.enum([
  'balances',
  'cash-flow',
  'recent',
  'budgets',
  'goals',
  'charts',
])
const layoutSchema = z.array(
  z.object({ id: sectionSchema, visible: z.boolean() }),
)
export type DashboardLayout = z.infer<typeof layoutSchema>
export const defaultDashboardLayout: DashboardLayout = sectionIds.map((id) => ({
  id,
  visible: true,
}))

export function useDashboardLayout(owner: string) {
  const key = `personal-finance-dashboard:${owner}`
  const [layout, setLayout] = useState<DashboardLayout>(() => {
    try {
      const parsed = layoutSchema.safeParse(
        JSON.parse(localStorage.getItem(key) ?? 'null'),
      )
      if (parsed.success) {
        const unique = new Map(parsed.data.map((item) => [item.id, item]))
        return [
          ...unique.values(),
          ...defaultDashboardLayout.filter((item) => !unique.has(item.id)),
        ]
      }
    } catch {
      /* Preferences remain usable when storage is unavailable. */
    }
    return defaultDashboardLayout
  })
  function update(next: DashboardLayout) {
    setLayout(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      /* Keep the in-memory preference. */
    }
  }
  return { layout, update }
}
