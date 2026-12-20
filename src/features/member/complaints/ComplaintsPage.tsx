import { useState } from 'react'
import { AddAction } from '@/components/shared/ListToolbar'
import { OpensHere } from '@/components/shared/OpensHere'
import NewComplaintPage from './NewComplaintPage'
import { CompactRow, ListCard, StatStrip } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { shortDate } from '../dates'
import { useMyComplaints } from './api'
import { isOpen, openFirst, StatusCircle, StatusTag } from './ui'

export default function ComplaintsPage() {
  const query = useMyComplaints()
  const [adding, setAdding] = useState(false)
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Complaints</h1>
        <AddAction label="New complaint" onClick={() => setAdding(true)} />
      </div>
      {adding && <OpensHere title="New complaint" onClose={() => setAdding(false)}><NewComplaintPage /></OpensHere>}

      <QueryList query={query} emptyTitle="No complaints yet">
        {(rows) => {
          const open = rows.filter((c) => isOpen(c.status)).length
          return (
            <>
              <StatStrip items={[{ label: 'Open', value: String(open) }, { label: 'Closed', value: String(rows.length - open) }]} />
              <ListCard>
                {openFirst(rows).map((c) => (
                  <CompactRow
                    key={c.id}
                    to={c.id}
                    avatar={<StatusCircle status={c.status} />}
                    title={c.title}
                    tag={<StatusTag status={c.status} />}
                    value={<span className="text-sm font-medium text-[var(--text-muted)]">{shortDate(c.created_at)}</span>}
                  />
                ))}
              </ListCard>
            </>
          )
        }}
      </QueryList>
    </>
  )
}
