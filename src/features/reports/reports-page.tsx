import { ChartNoAxesCombined } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { PageHeading } from '@/components/layout/page-heading'

export function ReportsPage() {
  return (
    <>
      <PageHeading
        title="Reports"
        description="Review financial activity and spending trends."
      />
      <Card className="flex flex-col items-center gap-3 py-16 text-center">
        <ChartNoAxesCombined
          size={32}
          className="text-muted-foreground"
          aria-hidden="true"
        />
        <h2 className="font-semibold">No reports yet</h2>
        <p className="text-sm text-muted-foreground">
          Reports will be available once transaction reporting is implemented.
        </p>
      </Card>
    </>
  )
}
