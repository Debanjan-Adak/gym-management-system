import { Link } from 'react-router'
import { ListCard, ListRow, RowHead } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatAgo } from '@/lib/format'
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
          <ListCard>
            {rows.map((c) => (
              <ListRow key={c.id}>
                <Link to={c.id} className="block">
                  <RowHead
                    title={c.title}
                    aside={<span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">{STATUS_LABEL[c.status]}</span>}
                    sub={`${CATEGORY_LABEL[c.category]} · ${VISIBILITY[c.visibility]} · ${directory.data?.get(c.created_by)?.email ?? 'Member'} · ${formatAgo(c.created_at)}`}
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
