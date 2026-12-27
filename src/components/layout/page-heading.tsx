export function PageHeading({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <header className="mb-7 space-y-2">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </header>
  )
}
