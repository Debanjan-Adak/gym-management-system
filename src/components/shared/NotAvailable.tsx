
// Honest placeholder for features whose screen is not built yet.
export function NotAvailable({ title }: { title: string; note?: string }) {
  return (
    <>
      <h1 className="text-4xl font-black">{title}</h1>
      <div className="mt-4 rounded-[var(--radius-lg)] border border-dashed p-6">
        <p className="font-semibold">Not available yet</p>
      </div>
    </>
  )
}
