import type { ReactNode } from 'react'

// The one list style for every list in the app: a single bordered card, rows split by dashed dividers
// (the Notifications look). Rows are plain <li>; give a row `className="py-4"` spacing through ListRow.

export function ListCard({ children, empty, className = '' }: { children: ReactNode; empty?: string; className?: string }) {
  return (
    <div className={`rounded-[var(--radius-lg)] border bg-card px-4 lg:px-6 ${className}`}>
      {empty && <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>}
      <ul className="divide-y divide-dashed divide-border">{children}</ul>
    </div>
  )
}

export function ListRow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <li className={`cv-auto py-4 ${className}`}>{children}</li>
}

/** A title on the left and a value or tag on the right, with a muted line underneath. The common row shape. */
export function RowHead({ title, aside, sub }: { title: ReactNode; aside?: ReactNode; sub?: ReactNode }) {
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 font-semibold">{title}</p>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      {sub && <div className="mt-0.5 text-xs text-[var(--text-faint)]">{sub}</div>}
    </>
  )
}
