import { useState } from 'react'
import { Plus } from '@phosphor-icons/react'
import { PageHead } from '@/components/kit/PageHead'
import { FilterPick, FilterRow } from '@/components/shared/FilterChips'
import { OpensHere } from '@/components/shared/OpensHere'
import NewComplaintPage from './NewComplaintPage'
import { CompactRow, ListCard, StatStrip } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { shortDate } from '../dates'
import { useMyComplaints } from './api'
import { isOpen, openFirst, StatusCircle, StatusTag } from './ui'

type Show = 'all' | 'open' | 'closed'
const SHOWS: { value: Show; label: string }[] = [{ value: 'all', label: 'All' }, { value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }]

export default function ComplaintsPage() {
  const query = useMyComplaints()
  const [adding, setAdding] = useState(false)
  const [show, setShow] = useState<Show>('all')
  return (
    <>
      <PageHead title="Complaints" actions={[{ label: 'New complaint', Icon: Plus, onClick: () => setAdding(true) }]} />
      {adding && <OpensHere title="New complaint" onClose={() => setAdding(false)}><NewComplaintPage /></OpensHere>}

      <QueryList query={query} emptyTitle="No complaints yet">
        {(rows) => {
          const open = rows.filter((c) => isOpen(c.status)).length
          const shown = show === 'all' ? rows : rows.filter((c) => isOpen(c.status) === (show === 'open'))
          return (
            <>
              <div className="max-lg:hidden"><StatStrip items={[{ label: 'Open', value: String(open) }, { label: 'Closed', value: String(rows.length - open) }]} /></div>
              <FilterRow><FilterPick label="Status" usual="all" value={show} onChange={setShow} options={SHOWS} /></FilterRow>
              <ListCard empty={shown.length === 0 ? `No ${show} complaints` : undefined}>
                {openFirst(shown).map((c) => (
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
