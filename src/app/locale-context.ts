import { createContext, useContext } from 'react'
import {
  locales,
  translate,
  translateError,
  transactionCount,
  type Language,
  type Message,
  type MessageValues,
} from '@/lib/i18n'
import { formatCalendarDate, chartLabel } from '@/lib/financial-period'
import { formatMoney } from '@/lib/money'
import type { Currency, TransactionKind } from '@/lib/database.types'
import { usePrivacy } from './privacy-context'

export const LocaleContext = createContext<{
  language: Language
  setLanguage: (language: Language) => void
}>({ language: 'en', setLanguage: () => {} })

export function useLocale() {
  const { language, setLanguage } = useContext(LocaleContext)
  const { hidden } = usePrivacy()
  const locale = locales[language]
  return {
    language,
    locale,
    privateAmounts: hidden,
    conceal: (value: string) => (hidden ? '••••' : value),
    setLanguage,
    t: (message: Message, values?: MessageValues) =>
      translate(language, message, values),
    error: (message: string) => translateError(language, message),
    validation: (message: string) =>
      translateError(language, message, 'Check the value entered.'),
    number: (value: number) => new Intl.NumberFormat(locale).format(value),
    count: (value: number, inPeriod = false) =>
      transactionCount(language, value, inPeriod),
    kindLabel: (kind: TransactionKind) =>
      translate(language, kind === 'income' ? 'Income' : 'Expense'),
    date: (value: string) => formatCalendarDate(value, language),
    chartLabel: (date: number, granularity: 'day' | 'month' | 'year') =>
      chartLabel(date, granularity, language),
    money: (minor: string | number | bigint, currency: Currency) =>
      hidden
        ? `${currency} ••••`
        : formatMoney(String(minor), currency, language),
  }
}
