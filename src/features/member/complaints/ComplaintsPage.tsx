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

      <QueryList query={query} emptyTitle="No complaints yet">
        {(rows) => (
          <ul className="flex flex-col gap-[var(--tile-gap)] pc-list">
            {rows.map((c) => (
              <li key={c.id} className="cv-auto">
                <Link to={c.id} className="block rounded-[var(--radius-lg)] border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-bold">{c.title}</h2>
                    <span className="shrink-0 rounded-full bg-secondary px-3 py-1 font-dot text-sm">{STATUS_LABEL[c.status]}</span>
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
