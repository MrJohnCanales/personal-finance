import { z } from 'zod'
import type { DateRange } from '@/lib/financial-period'

const unsigned = z.string().regex(/^\d+$/)
const signed = z.string().regex(/^-?\d+$/)
const flowSchema = z.object({
  currency: z.enum(['NIO', 'USD']),
  saved: unsigned,
  withdrawn: unsigned,
  spent: unsigned,
  net: signed,
})

const balanceSchema = flowSchema.extend({
  opening_reserved: unsigned,
  reserved: unsigned,
  available: signed,
  total: signed,
})

function validFlow(row: z.infer<typeof flowSchema>) {
  return (
    [row.saved, row.withdrawn, row.spent, row.net].every((value) =>
      /^-?\d+$/.test(value),
    ) &&
    BigInt(row.saved) - BigInt(row.withdrawn) - BigInt(row.spent) ===
      BigInt(row.net)
  )
}

const periodSchema = z
  .array(balanceSchema)
  .length(2)
  .refine(
    (rows) =>
      new Set(rows.map((row) => row.currency)).size === 2 &&
      rows.every(
        (row) =>
          validFlow(row) &&
          [row.opening_reserved, row.reserved, row.available, row.total].every(
            (value) => /^-?\d+$/.test(value),
          ) &&
          BigInt(row.opening_reserved) + BigInt(row.net) ===
            BigInt(row.reserved) &&
          BigInt(row.available) + BigInt(row.reserved) === BigInt(row.total),
      ),
  )

export const savingsPeriodSchema = z.object({
  current: periodSchema,
  previous: periodSchema.nullable(),
  trend: z.array(flowSchema.extend({ date: z.iso.date() }).refine(validFlow)),
})

export type SavingsPeriodSnapshot = z.infer<typeof savingsPeriodSchema>
export type SavingsPeriodMetrics = z.infer<typeof balanceSchema>
export type SavingsPeriodSelection = {
  range: DateRange
  previous: DateRange | null
  granularity: 'month' | 'year' | null
}
