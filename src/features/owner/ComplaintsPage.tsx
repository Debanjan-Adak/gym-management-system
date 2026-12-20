import { useState } from 'react'
import { Dropdown } from '@/components/shared/Dropdown'
import { CompactRow, ListCard, StatStrip } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { SearchBar, SearchField } from '@/components/shared/SearchField'
import { shortAgo } from '@/lib/short'
import { CATEGORY_LABEL } from '../member/complaints/api'
import { isOpen, openFirst, StatusCircle, StatusTag } from '../member/complaints/ui'
import { useAllComplaints, useDirectory } from './api'

// Open = anything still being worked on; Closed = resolved or not accepted.
type Show = 'open' | 'closed' | 'all'

export default function OwnerComplaintsPage() {
  const query = useAllComplaints()
  const directory = useDirectory()
  const [show, setShow] = useState<Show>('open')
  const [category, setCategory] = useState('all')
  const [q, setQ] = useState('')
  const all = query.data ?? []
  const open = all.filter((c) => isOpen(c.status)).length
  const inShow = (open: boolean) => show === 'all' || (show === 'open') === open
  const nameOf = (id: string) => {
    const who = directory.data?.get(id)
    return who?.full_name ?? who?.email ?? 'Member'
  }
  const needle = q.trim().toLowerCase()
  const shown = openFirst(all.filter((c) =>
    inShow(isOpen(c.status)) && (category === 'all' || c.category === category)
    && (!needle || `${c.title} ${nameOf(c.created_by)}`.toLowerCase().includes(needle)),
  ))

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Complaints</h1>
      {(query.isPending || all.length > 0) && (
        <StatStrip loading={query.isPending} items={[{ label: 'Open', value: String(open) }, { label: 'Closed', value: String(all.length - open) }]} />
      )}
      <SearchBar count={shown.length} noun={['complaint', 'complaints']} filters={
      <div className="flex flex-wrap items-center gap-3">
        <Dropdown label="Status" value={show} onChange={setShow} options={[
          { value: 'open', label: 'Open' },
          { value: 'closed', label: 'Closed' },
          { value: 'all', label: 'All' },
        ]} />
        <Dropdown label="Category" value={category} onChange={setCategory} options={[
          { value: 'all', label: 'All categories' },
          ...Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ value, label })),
        ]} />
      </div>
      }>
        <SearchField value={q} onChange={setQ} label="Search complaints" placeholder="Title or member" />
      </SearchBar>
      <QueryList query={query} emptyTitle="No complaints yet" emptyHint="Complaints that members send from their app show up here.">
        {() => (
          <ListCard empty={shown.length === 0 ? (needle ? 'No complaint matches that search' : 'No complaints here') : undefined}>
            {shown.map((c) => (
              <CompactRow
                key={c.id}
                to={c.id}
                avatar={<StatusCircle status={c.status} />}
                title={c.title}
                tag={<StatusTag status={c.status} />}
                meta={nameOf(c.created_by)}
                value={<span className="text-sm font-medium text-[var(--text-muted)]">{shortAgo(c.created_at)}</span>}
              />
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
