import { SlidersHorizontal } from '@phosphor-icons/react'
import { useState } from 'react'
import { Outlet } from 'react-router'
import { Block, PageHead, Row, RowGroup, type Tone } from '@/components/kit'
import { SelectField } from '@/components/shared/Field'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { SearchField } from '@/components/shared/SearchField'
import { Sheet } from '@/components/shared/Sheet'
import { btn, countBadge, type Tone as TagTone } from '@/components/shared/styles'
import { shortAgo } from '@/lib/short'
import { CATEGORY_LABEL, STATUS_LABEL, type Status } from '../member/complaints/api'
import { isOpen, openFirst } from '../member/complaints/ui'
import { useAllComplaints, useDirectory } from './api'

// Open = anything still being worked on; Closed = resolved or not accepted.
type Show = 'open' | 'new' | 'closed' | 'share' | 'all'
const SHOWS: Record<Show, string> = { open: 'Open', new: 'New', closed: 'Closed', share: 'To share', all: 'All' }
const TONE: Record<Status, TagTone> = { SUBMITTED: 'warn', UNDER_REVIEW: 'info', IN_PROGRESS: 'info', RESOLVED: 'good', REJECTED: 'bad' }

const inShow = (c: { status: Status; visibility: string }, show: Show) =>
  show === 'all' ? true
  : show === 'new' ? c.status === 'SUBMITTED'
  : show === 'share' ? c.visibility === 'COMMUNITY_PENDING'
  : isOpen(c.status) === (show === 'open')

export default function OwnerComplaintsPage() {
  const query = useAllComplaints()
  const directory = useDirectory()
  const [show, setShow] = useState<Show>('open')
  const [category, setCategory] = useState('all')
  const [q, setQ] = useState('')
  const [filtering, setFiltering] = useState(false)
  const all = query.data ?? []
  const nameOf = (id: string) => {
    const who = directory.data?.get(id)
    return who?.full_name ?? who?.email ?? 'Member'
  }
  const needle = q.trim().toLowerCase()
  const shown = openFirst(all.filter((c) =>
    inShow(c, show) && (category === 'all' || c.category === category)
    && (!needle || `${c.title} ${nameOf(c.created_by)}`.toLowerCase().includes(needle)),
  ))
  const paged = usePaged(shown)
  const applied = (show !== 'open' ? 1 : 0) + (category !== 'all' ? 1 : 0)
  const count = (s: Show) => (query.data ? String(all.filter((c) => inShow(c, s)).length) : '–')
  const tiles: { show: Show; tone: Tone }[] = [
    { show: 'open', tone: 'orange' }, { show: 'new', tone: 'lilac' }, { show: 'closed', tone: 'pink' }, { show: 'share', tone: 'yellow' },
  ]
  const title = show === 'all' ? 'All complaints' : SHOWS[show]

  return (
    <>
      <PageHead title="Complaints" />
      <Outlet />

      {query.isError ? (
        <p role="alert" className="flex flex-wrap items-center gap-3 text-base">Couldn’t load complaints. <button type="button" onClick={() => query.refetch()} className={btn('secondary', 'md')}>Try again</button></p>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
            {tiles.map((t) => (
              <Block key={t.show} tone={t.tone} label={SHOWS[t.show]} figure={count(t.show)} loading={query.isPending} onOpen={() => setShow(t.show)} />
            ))}
          </div>

          <div className="mb-4 flex items-center justify-end gap-2">
            <SearchField value={q} onChange={setQ} label="Search complaints" placeholder="Title or member" className="min-w-0 max-lg:flex-1 lg:w-80" />
            <button type="button" aria-haspopup="dialog" onClick={() => setFiltering(true)} className={btn('secondary', 'lg', 'max-sm:size-12 max-sm:px-0')}>
              <SlidersHorizontal size={20} weight="bold" aria-hidden="true" /><span className="max-sm:sr-only">Filter</span>{applied > 0 && <span className={countBadge}>{applied}</span>}
            </button>
          </div>

          <RowGroup
            title={title}
            count={shown.length}
            loading={query.isPending}
            empty={needle ? 'No complaint matches that search' : all.length === 0 ? 'No complaints yet' : 'No complaints here'}
            className="[&>ul]:lg:grid [&>ul]:lg:grid-cols-2"
          >
            {paged.rows.map((c) => (
              <Row
                key={c.id}
                to={c.id}
                avatar={<Avatar name={nameOf(c.created_by)} />}
                title={c.title}
                line={`${nameOf(c.created_by)} · ${shortAgo(c.created_at)}`}
                status={{ label: STATUS_LABEL[c.status], tone: TONE[c.status] }}
              />
            ))}
          </RowGroup>
          <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
        </>
      )}

      <Sheet open={filtering} onClose={() => setFiltering(false)} title="Filter complaints">
        <div className="flex flex-col gap-4">
          <SelectField label="Status" value={show} onChange={(e) => setShow(e.target.value as Show)}>
            {Object.entries(SHOWS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </SelectField>
          <SelectField label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All categories</option>
            {Object.entries(CATEGORY_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </SelectField>
        </div>
      </Sheet>
    </>
  )
}
