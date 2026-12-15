import { ChatCircleText, Plus } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { shortDate } from '../dates'
import { CATEGORY_LABEL, STATUS_LABEL, useMyComplaints } from './api'

export default function ComplaintsPage() {
  const query = useMyComplaints()
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Complaints</h1>
        <Link
          to="new"
          aria-label="New complaint"
          className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-[var(--markr)] text-[var(--occ-fg)]"
        >
          <Plus size={24} weight="bold" aria-hidden="true" />
        </Link>
      </div>

      <QueryList query={query} emptyTitle="No complaints yet">
        {(rows) => (
          <ListCard>
            {rows.map((c) => (
              <CompactRow
                key={c.id}
                to={c.id}
                avatar={<Avatar><ChatCircleText size={22} /></Avatar>}
                title={c.title}
                tag={<RowTag tone={c.status === 'RESOLVED' ? 'good' : c.status === 'REJECTED' ? 'warn' : 'neutral'}>{STATUS_LABEL[c.status]}</RowTag>}
                meta={`${CATEGORY_LABEL[c.category]} · ${shortDate(c.created_at)}`}
              />
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
