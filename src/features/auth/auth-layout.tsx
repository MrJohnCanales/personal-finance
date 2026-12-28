import type { ReactNode } from 'react'
import { Wallet } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { LanguageSelect } from '@/components/ui/language-select'
import { useLocale } from '@/app/locale-context'

export function AuthLayout({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const { t } = useLocale()
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,var(--muted),transparent_70%)] p-4 sm:p-6">
      <Card className="w-full max-w-md space-y-6 p-5 shadow-lg sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
          <div className="flex items-center gap-2.5 font-bold tracking-tight">
            <span className="inline-flex shrink-0 rounded-xl bg-primary p-2.5 text-primary-foreground">
              <Wallet size={24} aria-hidden="true" />
            </span>
            {t('Personal Finance')}
          </div>
          <LanguageSelect />
        </div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {title}
        </h1>
        {children}
      </Card>
    </main>
  )
}
