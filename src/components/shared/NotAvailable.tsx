import { Link } from 'react-router'

// Honest placeholder for features whose backend or screen is not built yet.
export function NotAvailable({ title, note }: { title: string; note?: string }) {
  return (
    <>
      <h1 className="text-4xl font-black">{title}</h1>
      <div className="mt-4 rounded-[var(--radius-lg)] border border-dashed p-6">
        <p className="font-semibold">Not available yet</p>
        <p className="mt-1 text-sm text-muted-foreground">{note ?? 'This feature is still being built.'}</p>
      </div>
      <Link to="/member/more" className="mt-4 inline-flex min-h-12 min-w-12 items-center text-sm underline">Back</Link>
    </>
  )
}
