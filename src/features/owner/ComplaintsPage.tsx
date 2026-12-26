import { useState } from 'react'
import { Outlet } from 'react-router'
import { Block, PageHead, Row, RowGroup, type Tone } from '@/components/kit'
import { FilterPick, FilterRow } from '@/components/shared/FilterChips'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { SearchField, STICKY_PAGE, STICKY_PC } from '@/components/shared/SearchField'
import { btn, type Tone as TagTone } from '@/components/shared/styles'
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
          <div className="mb-4 hidden gap-2 lg:grid lg:grid-cols-4">
            {tiles.map((t) => (
              <Block key={t.show} tone={t.tone} label={SHOWS[t.show]} figure={count(t.show)} loading={query.isPending} onOpen={() => setShow(t.show)} />
            ))}
          </div>

          {/* A phone picks with one bar in place of the tiles: what needs an answer, what is done, everything. */}
          <div className="mb-4 lg:hidden">
            <FilterTabs label="Show" value={show === 'closed' || show === 'all' ? show : 'open'} onChange={setShow} tabs={[{ id: 'open', label: `Open ${query.isPending ? '' : count('open')}`.trim() }, { id: 'closed', label: 'Closed' }, { id: 'all', label: 'All' }]} />
          </div>
          <div className={`max-lg:contents ${STICKY_PC} lg:flex lg:gap-2 lg:pb-0`}>
            <div className={`${STICKY_PAGE} -mt-2 lg:contents`}><SearchField value={q} onChange={setQ} label="Search title or member" className="lg:w-80" /></div>
            <FilterRow>
              <span className="hidden lg:contents"><FilterPick label="Status" usual="open" value={show} onChange={setShow} options={(Object.keys(SHOWS) as Show[]).map((value) => ({ value, label: SHOWS[value] }))} /></span>
              <FilterPick label="Category" usual="all" value={category} onChange={setCategory} options={[{ value: 'all', label: 'All categories' }, ...Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ value, label }))]} />
            </FilterRow>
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
                wrap
                line={`${nameOf(c.created_by)} · ${shortAgo(c.created_at)}`}
                status={{ label: STATUS_LABEL[c.status], tone: TONE[c.status] }}
              />
            ))}
          </RowGroup>
          <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
        </>
      )}
    </>
  )
}
