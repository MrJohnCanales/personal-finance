import { z } from 'zod'
import { currencies, kinds } from '@/features/transactions/transaction-domain'

export {
  presetRange,
  chartDate,
  chartLabel,
  customRangeSchema,
  type DateRange,
} from '@/lib/financial-period'
export { formatMoney } from '@/lib/money'

const minor = z.string().regex(/^-?\d+$/)
const currency = z.enum(currencies)
const summarySchema = z.object({
  currency,
  income: minor,
  expenses: minor,
  balance: minor,
  opening: minor,
  count: z.number().int().nonnegative(),
})
const pointSchema = z.object({
  currency,
  date: z.iso.date(),
  income: minor,
  expenses: minor,
  balance: minor,
})

export const snapshotSchema = z.object({
  summaries: z
    .array(summarySchema)
    .length(2)
    .refine(
      (rows) =>
        rows.some((row) => row.currency === 'NIO') &&
        rows.some((row) => row.currency === 'USD'),
    ),
  granularity: z.enum(['day', 'month', 'year']),
  timeline: z.array(pointSchema),
  categories: z.array(
    z.object({ currency, id: z.uuid(), name: z.string(), amount: minor }),
  ),
  recent: z
    .array(
      z.object({
        id: z.uuid(),
        currency,
        kind: z.enum(kinds),
        amount: minor,
        description: z.string(),
        date: z.iso.date(),
        category: z.string(),
      }),
    )
    .max(5),
})

export type DashboardSnapshot = z.infer<typeof snapshotSchema>
export type DashboardSummary = z.infer<typeof summarySchema>
