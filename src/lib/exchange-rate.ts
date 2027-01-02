import type { Currency } from '@/lib/database.types'
import type { Language } from '@/lib/i18n'

// Store NIO per USD in ten-thousandths, without binary decimal calculations.
export function parseExchangeRate(
  value: string,
  language: Language,
): number | null {
  const normalized =
    language === 'es' ? value.trim().replace(',', '.') : value.trim()
  const match = /^(\d{1,6})(?:\.(\d{1,4}))?$/.exec(normalized)
  if (!match) return null
  const rate =
    BigInt(match[1]) * 10000n + BigInt((match[2] ?? '').padEnd(4, '0'))
  return rate > 0n && rate <= 1000000000n ? Number(rate) : null
}

export function formatExchangeRate(rate: number): string {
  const scaled = BigInt(rate)
  return `${scaled / 10000n}.${String(scaled % 10000n).padStart(4, '0')}`
}

// Match PostgreSQL convert_minor rounding using exact integer arithmetic.
export function convertMinor(
  amount: number,
  source: Currency,
  target: Currency,
  rate: number,
): bigint {
  const minor = BigInt(amount)
  const scaledRate = BigInt(rate)
  if (source === target) return minor
  return source === 'USD'
    ? (minor * scaledRate + 5000n) / 10000n
    : (minor * 10000n + scaledRate / 2n) / scaledRate
}
