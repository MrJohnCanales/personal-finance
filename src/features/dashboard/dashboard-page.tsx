import { ArrowDownLeft, ArrowUpRight, Wallet, ReceiptText } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { PageHeading } from '@/components/layout/page-heading'
import { Link } from 'react-router'

export function DashboardPage() {
  return (
    <>
      <PageHeading
        title="Dashboard"
        description="An overview of your personal finances."
      />
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Available balance', icon: Wallet },
          { label: 'Total income', icon: ArrowDownLeft },
          { label: 'Total expenses', icon: ArrowUpRight },
        ].map(({ label, icon: Icon }) => (
          <Card key={label}>
            <div className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
              {label}
              <Icon size={20} className="text-primary" aria-hidden="true" />
            </div>
            <p className="mt-4 text-2xl font-semibold">—</p>
            <p className="mt-1 text-xs text-muted-foreground">
              No financial data yet
            </p>
          </Card>
        ))}
      </div>
      <Card className="mt-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Recent transactions</h2>
          <Link
            to="/transactions"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            View all
          </Link>
        </div>
        <div className="flex flex-col items-center gap-3 py-12 text-center">
          <ReceiptText
            size={32}
            className="text-muted-foreground"
            aria-hidden="true"
          />
          <p className="font-medium">No transactions yet</p>
          <p className="text-sm text-muted-foreground">
            Your latest activity will appear here.
          </p>
        </div>
      </Card>
    </>
  )
}
