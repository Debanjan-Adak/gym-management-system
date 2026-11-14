import { Plus } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { QueryList } from '@/components/shared/QueryState'
import { formatDate } from '@/lib/format'
import { CATEGORY_LABEL, STATUS_LABEL, useMyComplaints } from './api'

export default function ComplaintsPage() {
  const query = useMyComplaints()
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Complaints</h1>
        <Link
          to="new"
          aria-label="New complaint"
          className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground"
        >
          <Plus size={24} weight="bold" aria-hidden="true" />
        </Link>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">Complaints go to the gym owner. They are private unless you ask to share them.</p>

      <QueryList query={query} emptyTitle="No complaints yet." emptyHint="Use the plus button to tell the gym about a problem.">
        {(rows) => (
          <ul className="flex flex-col gap-[var(--tile-gap)]">
            {rows.map((c) => (
              <li key={c.id} className="cv-auto">
                <Link to={c.id} className="block rounded-[var(--radius-lg)] border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-extrabold">{c.title}</h2>
                    <span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs">{STATUS_LABEL[c.status]}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {CATEGORY_LABEL[c.category]} · {formatDate(c.created_at)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </QueryList>
    </>
  )
}
