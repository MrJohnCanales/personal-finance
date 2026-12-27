import type { ReactNode } from 'react'
import { Wallet } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { LanguageSelect } from '@/components/ui/language-select'

export function AuthLayout({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-5">
      <Card className="w-full max-w-sm space-y-5 p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex rounded-lg bg-primary p-3 text-primary-foreground">
            <Wallet size={24} aria-hidden="true" />
          </span>
          <LanguageSelect />
        </div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {children}
      </Card>
    </main>
  )
}
