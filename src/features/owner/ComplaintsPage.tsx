import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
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
            {rows.map((c) => {
              const who = directory.data?.get(c.created_by)
              const name = who?.full_name ?? who?.email ?? 'Member'
              return (
                <ListItem
                  key={c.id}
                  to={c.id}
                  avatar={<Avatar name={name} />}
                  who={name}
                  action="sent a complaint:"
                  target={c.title}
                  aside={<span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">{STATUS_LABEL[c.status]}</span>}
                  date={`${CATEGORY_LABEL[c.category]} · ${VISIBILITY[c.visibility]}`}
                  ago={formatAgo(c.created_at)}
                />
              )
            })}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
