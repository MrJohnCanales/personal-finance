export function PageHeading({
  title,
  description,
}: {
  title: string
  description?: string
}) {
  return (
    <header className="mb-3 space-y-1.5">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
        {title}
      </h1>
      {description && (
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
    </header>
  )
}
