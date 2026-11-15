import { Link } from 'react-router'
import { QueryList } from '@/components/shared/QueryState'
import { formatDate } from '@/lib/format'
import { CATEGORY_LABEL, STATUS_LABEL } from '../member/complaints/api'
import { useAllComplaints, useDirectory } from './api'

const VISIBILITY: Record<string, string> = { PRIVATE: 'Private', COMMUNITY_PENDING: 'Asked to share', COMMUNITY: 'Shared' }

export default function OwnerComplaintsPage() {
  const query = useAllComplaints()
  const directory = useDirectory()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Complaints</h1>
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
                    {CATEGORY_LABEL[c.category]} · {VISIBILITY[c.visibility]} · {directory.data?.get(c.created_by)?.email ?? 'Member'} · {formatDate(c.created_at)}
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
