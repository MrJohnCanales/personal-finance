import { ReceiptText } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { PageHeading } from '@/components/layout/page-heading'

export function TransactionsPage() {
  return (
    <>
      <PageHeading
        title="Transactions"
        description="Track income and expenses in NIO and USD."
      />
      <Card className="flex flex-col items-center gap-3 py-16 text-center">
        <ReceiptText
          size={32}
          className="text-muted-foreground"
          aria-hidden="true"
        />
        <h2 className="font-semibold">No transactions yet</h2>
        <p className="text-sm text-muted-foreground">
          Transaction entry and history will be available in a later milestone.
        </p>
      </Card>
    </>
  )
}
