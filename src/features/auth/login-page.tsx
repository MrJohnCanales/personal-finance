import { Wallet } from 'lucide-react'
import { Link } from 'react-router'
import { Card } from '@/components/ui/card'

export function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-5">
      <Card className="w-full max-w-sm space-y-5 p-7">
        <span className="inline-flex rounded-lg bg-primary p-3 text-primary-foreground">
          <Wallet size={24} aria-hidden="true" />
        </span>
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <p className="text-sm text-muted-foreground">
          Personal Finance uses private, invitation-only accounts.
          Authentication will be available in the next milestone.
        </p>
        <Link
          to="/"
          className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"
        >
          Return to dashboard
        </Link>
      </Card>
    </main>
  )
}
