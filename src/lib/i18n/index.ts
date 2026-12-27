import spanish from './es.json'

export const languages = ['en', 'es'] as const
export type Language = (typeof languages)[number]
export type Message = keyof typeof spanish
export type MessageValues = Record<string, string | number>
export const locales: Record<Language, string> = { en: 'en-US', es: 'es-NI' }

export function isLanguage(value: unknown): value is Language {
  return value === 'en' || value === 'es'
}

export function translate(
  language: Language,
  message: Message,
  values: MessageValues = {},
): string {
  const template = language === 'es' ? spanish[message] : message
  return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
    String(values[key] ?? '{' + key + '}'),
  )
}

export function translateError(
  language: Language,
  message: string,
  fallback: Message = 'Something went wrong. Please try again.',
): string {
  return translate(
    language,
    Object.hasOwn(spanish, message) ? (message as Message) : fallback,
  )
}

export function transactionCount(
  language: Language,
  count: number,
  inPeriod = false,
): string {
  const singular =
    new Intl.PluralRules(locales[language]).select(count) === 'one'
  const message: Message = inPeriod
    ? singular
      ? '{count} transaction in the selected period'
      : '{count} transactions in the selected period'
    : singular
      ? '{count} transaction'
      : '{count} transactions'
  return translate(language, message, {
    count: new Intl.NumberFormat(locales[language]).format(count),
  })
}
