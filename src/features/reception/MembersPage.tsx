import { NoValue } from '@/components/shared/NoValue'
import { Plus } from '@phosphor-icons/react'
import { useDeferredValue, useState } from 'react'
import { Link } from 'react-router'
import { Block, PageHead, Row, RowGroup, type Tone } from '@/components/kit'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { DataToolbar } from '@/components/shared/DataTable'
import { Dropdown } from '@/components/shared/Dropdown'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { TableSkeleton } from '@/components/shared/Skeleton'
import { TABLE_FRAME } from '@/components/shared/StatusTag'
import type { Tone as TagTone } from '@/components/shared/styles'
import { tagCls } from '@/components/shared/styles'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { shortDate } from '@/lib/short'
import { addDays, todayIst } from '../owner/ist'
import { useMemberPanel } from '../owner/MemberPanel'
import { idLabel, useFingerprintIds } from '../staff/members-api'
import { plainContact } from './contactPlain'
import { useMemberSearch } from './reception-api'

type Member = NonNullable<ReturnType<typeof useMemberSearch>['data']>[number]
type Filter = 'all' | 'ending' | 'expired' | 'noplan' | 'inside'
type Sort = 'name' | 'ending' | 'status'
const SORTS = [
  { value: 'name', label: 'Name' },
  { value: 'ending', label: 'Ending soonest' },
  { value: 'status', label: 'Plan status' },
] as const
const STATUS_ORDER: Record<string, number> = { ACTIVE: 0, FROZEN: 1, SCHEDULED: 2, EXPIRED: 3 }
const COUNTS: { id: Filter; label: string; tone: Tone }[] = [
  { id: 'all', label: 'Members', tone: 'orange' },
  { id: 'ending', label: 'Ending soon', tone: 'lilac' },
  { id: 'expired', label: 'Expired', tone: 'pink' },
  { id: 'inside', label: 'Inside now', tone: 'yellow' },
]

/** A member's state as one pill: the same words on the table and the phone rows. */
function state(m: Member, week: string): { label: string; tone: TagTone } {
  if (m.inside) return { label: 'In gym', tone: 'good' }
  if (!m.sub_status) return { label: 'No plan', tone: 'neutral' }
  if (m.sub_status === 'EXPIRED') return { label: 'Expired', tone: 'bad' }
  if (m.sub_status === 'FROZEN') return { label: 'Frozen', tone: 'info' }
  if (m.sub_status === 'SCHEDULED') return { label: 'Starts soon', tone: 'info' }
  if (m.sub_end && m.sub_end <= week) return { label: 'Ending soon', tone: 'warn' }
  return { label: 'Active', tone: 'good' }
}

/** The members themselves: a table on PC, one card of rows on phones. Every row is a real link to members/:id. */
function List({ rows, week, ids }: { rows: Member[]; week: string; ids: Map<string, number[]> | undefined }) {
  const paged = usePaged(rows)
  const empty = 'No match'
  const name = (m: Member) => m.full_name ?? m.email ?? 'Member'
  return (
    <>
      <div className={`${TABLE_FRAME} max-lg:hidden`}>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Member</TableHead><TableHead>ID</TableHead><TableHead>Plan</TableHead><TableHead>Ends</TableHead><TableHead>Status</TableHead><TableHead className="w-32"><span className="sr-only">Contact</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((m) => (
              <TableRow key={m.user_id}>
                <TableCell>
                  <Link to={m.user_id} className="flex min-h-11 items-center gap-3">
                    <Avatar name={name(m)} />
                    <span className="min-w-0">
                      <span className="block break-words text-base font-bold">{name(m)}</span>
                      <span className="block text-sm text-muted-foreground">{m.phone ?? m.email ?? <NoValue />}</span>
                    </span>
                  </Link>
                </TableCell>
                <TableCell className="whitespace-nowrap text-base">{idLabel(ids?.get(m.user_id)) || <NoValue />}</TableCell>
                <TableCell className="text-base">{m.sub_plan ?? <NoValue />}</TableCell>
                <TableCell className="whitespace-nowrap text-base">{m.sub_end ? shortDate(m.sub_end) : <NoValue />}</TableCell>
                <TableCell><span className={tagCls(state(m, week).tone)}>{state(m, week).label}</span></TableCell>
                <TableCell className="w-32"><span className={plainContact}><ContactIcons phone={m.phone} name={name(m)} /></span></TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-base text-muted-foreground">{empty}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      <RowGroup title="All members" count={rows.length} empty={empty} className="lg:hidden">
        {paged.rows.map((m) => (
          <Row
            key={m.user_id}
            to={m.user_id}
            avatar={<Avatar name={name(m)} />}
            title={name(m)}
            line={m.sub_end ? `Till ${shortDate(m.sub_end)}` : (m.phone ?? m.email ?? <NoValue />)}
            status={state(m, week).label === 'Active' ? undefined : state(m, week).label === 'Ending soon' ? { label: 'Ending', tone: 'warn' } : state(m, week)}
          />
        ))}
      </RowGroup>
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </>
  )
}

/** Find a member by name, email or phone, and narrow the list by membership state. */
export function ReceptionMembersPage() {
  const [text, setText] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('name')
  const [today] = useState(todayIst)
  const query = useDeferredValue(text.trim())
  const search = useMemberSearch(query)
  const fingerIds = useFingerprintIds()
  const panel = useMemberPanel(true)

  const week = addDays(today, 7)
  const matches = (m: Member, f: Filter) =>
    f === 'all' ? true
    : f === 'ending' ? m.sub_status === 'ACTIVE' && !!m.sub_end && m.sub_end <= week
    : f === 'expired' ? m.sub_status === 'EXPIRED'
    : f === 'noplan' ? !m.sub_status
    : m.inside
  const all = search.data ?? []
  const count = (f: Filter) => all.filter((m) => matches(m, f)).length
  const widest = search.data ? String(all.length) : '00'

  return (
    <>
      <PageHead title="Members" actions={[{ label: 'Add member', Icon: Plus, to: '/reception/invitations?add=1' }]} />
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {COUNTS.map((c) => (
          <Block
            key={c.id} tone={c.tone} label={c.label} fit={widest} loading={search.isPending}
            figure={search.data ? String(count(c.id)) : '–'}
            note={filter === c.id && c.id !== 'all' ? 'Showing' : undefined}
            onOpen={() => setFilter((f) => (f === c.id ? 'all' : c.id))}
          />
        ))}
      </div>
      <DataToolbar
        search={text}
        onSearch={setText}
        placeholder="Name, ID, phone or email"
        status={{ value: filter, onChange: (v) => setFilter(v as Filter), options: [
          { value: 'all', label: 'All', count: all.length },
          { value: 'ending', label: 'Ending soon', count: count('ending') },
          { value: 'expired', label: 'Expired', count: count('expired') },
          { value: 'noplan', label: 'No plan', count: count('noplan') },
          { value: 'inside', label: 'Inside', count: count('inside') },
        ] }}
        filters={<Dropdown label="Sort by" value={sort} options={[...SORTS]} onChange={setSort} />}
      />
      <div onClickCapture={panel.onClickCapture}>
        <QueryList skeleton={<TableSkeleton toolbar={false} phoneList cols={6} />} query={search} emptyTitle={query ? 'No match' : 'No members yet'}>
          {(rows) => (
            <List
              week={week}
              ids={fingerIds.data}
              rows={rows.filter((m) => matches(m, filter)).sort((a, b) =>
                sort === 'ending' ? (a.sub_end ?? '9999').localeCompare(b.sub_end ?? '9999')
                : sort === 'status' ? (STATUS_ORDER[a.sub_status ?? ''] ?? 9) - (STATUS_ORDER[b.sub_status ?? ''] ?? 9)
                : (a.full_name ?? a.email ?? '').localeCompare(b.full_name ?? b.email ?? ''))}
            />
          )}
        </QueryList>
      </div>
      {panel.element}
    </>
  )
}
