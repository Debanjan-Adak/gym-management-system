import { Plus } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { ListCard, ListRow, RowHead } from '@/components/shared/ListCard'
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
          <ListCard>
            {rows.map((c) => (
              <ListRow key={c.id}>
                <Link to={c.id} className="block">
                  <RowHead
                    title={c.title}
                    aside={<span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">{STATUS_LABEL[c.status]}</span>}
                    sub={`${CATEGORY_LABEL[c.category]} · ${formatDate(c.created_at)}`}
                  />
                </Link>
              </ListRow>
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
