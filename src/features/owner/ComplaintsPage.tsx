import { Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { shortAgo } from '@/lib/short'
import { CATEGORY_LABEL, STATUS_LABEL } from '../member/complaints/api'
import { useAllComplaints, useDirectory } from './api'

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
                <CompactRow
                  key={c.id}
                  to={c.id}
                  avatar={<Avatar name={name} />}
                  title={c.title}
                  meta={`${STATUS_LABEL[c.status]} · ${name} · ${CATEGORY_LABEL[c.category]} · ${shortAgo(c.created_at)}`}
                />
              )
            })}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
