import type { Currency } from './database.types'
import { locales, type Language } from './i18n'

export function parseMinorUnits(value: string): number | null {
  const match = /^(\d{1,16})(?:\.(\d{1,2}))?$/.exec(value.trim())
  if (!match) return null
  const amount =
    BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'))
  return amount > 0n && amount <= BigInt(Number.MAX_SAFE_INTEGER)
    ? Number(amount)
    : null
}

export function decimalAmount(minor: number | bigint): string {
  const signed = BigInt(minor)
  const amount = signed < 0n ? -signed : signed
  return `${signed < 0n ? '-' : ''}${amount / 100n}.${String(amount % 100n).padStart(2, '0')}`
}

export function displayAmount(
  minor: number | bigint,
  language: Language = 'en',
): string {
  const signed = BigInt(minor)
  const magnitude = signed < 0n ? -signed : signed
  const whole = new Intl.NumberFormat(locales[language], {
    maximumFractionDigits: 0,
  }).format(magnitude / 100n)
  const separator =
    new Intl.NumberFormat(locales[language])
      .formatToParts(1.1)
      .find((part) => part.type === 'decimal')?.value ?? '.'
  return `${signed < 0n ? '-' : ''}${whole}${separator}${String(magnitude % 100n).padStart(2, '0')}`
}

export function formatMoney(
  value: string,
  code: Currency,
  language: Language = 'en',
) {
  return `${code} ${displayAmount(BigInt(value), language)}`
}

export function normalizeDecimalInput(value: string, language: Language) {
  return language === 'es' && /^\d+,\d{1,2}$/.test(value.trim())
    ? value.trim().replace(',', '.')
    : value
}
