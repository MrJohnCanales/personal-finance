import type { Currency } from './database.types'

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

export function displayAmount(minor: number | bigint): string {
  const [whole, fraction] = decimalAmount(minor).split('.')
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction}`
}

export function formatMoney(value: string, code: Currency) {
  return `${code} ${displayAmount(BigInt(value))}`
}
