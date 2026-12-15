import { useState } from 'react'
import { Dropdown } from '@/components/shared/Dropdown'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { SearchBar, SearchField } from '@/components/shared/SearchField'
import { shortAgo } from '@/lib/short'
import { CATEGORY_LABEL, STATUS_LABEL } from '../member/complaints/api'
import { useAllComplaints, useDirectory } from './api'

// Open = anything still being worked on; Closed = resolved or not accepted.
type Show = 'open' | 'closed' | 'all'
const OPEN = new Set(['SUBMITTED', 'UNDER_REVIEW', 'IN_PROGRESS'])

export default function OwnerComplaintsPage() {
  const query = useAllComplaints()
  const directory = useDirectory()
  const [show, setShow] = useState<Show>('open')
  const [category, setCategory] = useState('all')
  const [q, setQ] = useState('')
  const all = query.data ?? []
  const inShow = (status: string) => show === 'all' || (show === 'open') === OPEN.has(status)
  const nameOf = (id: string) => {
    const who = directory.data?.get(id)
    return who?.full_name ?? who?.email ?? 'Member'
  }
  const needle = q.trim().toLowerCase()
  const shown = all.filter((c) =>
    inShow(c.status) && (category === 'all' || c.category === category)
    && (!needle || `${c.title} ${nameOf(c.created_by)}`.toLowerCase().includes(needle)),
  )

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Complaints</h1>
      <SearchBar count={shown.length} noun={['complaint', 'complaints']} filters={
      <div className="flex flex-wrap items-center gap-3">
        <FilterTabs label="Show complaints" value={show} onChange={setShow} tabs={[
          { id: 'open', label: 'Open', count: all.filter((c) => OPEN.has(c.status)).length },
          { id: 'closed', label: 'Closed', count: all.filter((c) => !OPEN.has(c.status)).length },
          { id: 'all', label: 'All', count: all.length },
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
            {shown.map((c) => {
              const name = nameOf(c.created_by)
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
