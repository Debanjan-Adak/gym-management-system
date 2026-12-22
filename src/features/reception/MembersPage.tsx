import { NoValue } from '@/components/shared/NoValue'
import { Plus } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Block, PageHead, Row, RowGroup, type Tone } from '@/components/kit'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { DataToolbar } from '@/components/shared/DataTable'
import { FilterPick } from '@/components/shared/FilterChips'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { TableSkeleton } from '@/components/shared/Skeleton'
import { TABLE_FRAME } from '@/components/shared/StatusTag'
import type { Tone as TagTone } from '@/components/shared/styles'
import { tagCls } from '@/components/shared/styles'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { shortDate } from '@/lib/short'
import { addDays, planDaysLeft, todayIst } from '../owner/ist'
import { useMemberPanel } from '../owner/MemberPanel'
import { useGymProfile } from '@/features/public/api'
import { useSessions } from '../owner/api'
import { hello, planText } from '../staff/comms/wa-text'
import { PickRow, SelectionBar, useSelection } from '../staff/AddToGroup'
import { Tick } from '../owner/table-parts'
import { idLabel, type DirectoryRow } from '../staff/members-api'
import { ClearFilters, useMemberList } from '../staff/members-filter'
import { plainContact } from './contactPlain'
import { openRegister } from '@/features/staff/windows'

type Member = DirectoryRow & { inside: boolean }
type Filter = 'all' | 'ending' | 'expired' | 'noplan' | 'inside'
type Sort = 'name' | 'ending' | 'status'
const SORTS = [
  { value: 'name', label: 'Name' },
  { value: 'ending', label: 'Ending first' },
  { value: 'status', label: 'Plan status' },
] as const
const STATUS_ORDER: Record<string, number> = { ACTIVE: 0, FROZEN: 1, SCHEDULED: 2, EXPIRED: 3 }
const COUNTS: { id: Filter; label: string; tone: Tone }[] = [
  { id: 'all', label: 'Members', tone: 'orange' },
  { id: 'ending', label: 'Ending', tone: 'lilac' },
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
function List({ rows, week, gym, ids, selection }: { selection: ReturnType<typeof useSelection>; rows: Member[]; week: string; gym: string; ids: Map<string, number[]> | undefined }) {
  const paged = usePaged(rows)
  const empty = 'No match'
  const name = (m: Member) => m.full_name ?? m.email ?? 'Member'
  /** A renewal reminder when the plan is ending or over, otherwise a plain hello. */
  const waText = (m: Member) => ['Ending soon', 'Expired'].includes(state({ ...m, inside: false }, week).label) ? planText(m.full_name, m.sub_plan, planDaysLeft(m.sub_end), gym) : hello(m.full_name, gym)
  return (
    <>
      <SelectionBar members={rows.filter((m) => selection.picked.has(m.user_id))} onClear={selection.clear} />
      <div className={`${TABLE_FRAME} max-lg:hidden`}>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-11 px-2"><Tick label="Select everyone on this page" checked={paged.rows.length > 0 && paged.rows.every((m) => selection.picked.has(m.user_id))} onChange={(v) => selection.pick(paged.rows.map((m) => m.user_id), v)} /></TableHead>
              <TableHead>Member</TableHead><TableHead>ID</TableHead><TableHead>Plan</TableHead><TableHead>Ends</TableHead><TableHead>Status</TableHead><TableHead className="w-32"><span className="sr-only">Contact</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((m) => (
              <TableRow key={m.user_id} data-state={selection.picked.has(m.user_id) ? 'selected' : undefined}>
                <TableCell className="w-11 px-2"><Tick label={`Select ${name(m)}`} checked={selection.picked.has(m.user_id)} onChange={(v) => selection.pick([m.user_id], v)} /></TableCell>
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
                <TableCell className="w-32"><span className={plainContact}><ContactIcons phone={m.phone} name={name(m)} text={waText(m)} /></span></TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-base text-muted-foreground">{empty}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      <RowGroup title="All members" count={rows.length} empty={empty} className="lg:hidden">
        {paged.rows.map((m) => selection.selecting ? <PickRow key={m.user_id} name={name(m)} line={m.sub_plan ?? 'No plan'} on={selection.picked.has(m.user_id)} onChange={(v) => selection.pick([m.user_id], v)} /> : (
          <Row
            key={m.user_id}
            to={m.user_id}
            avatar={<Avatar name={name(m)} />}
            title={name(m)}
            line={m.sub_end ? `Till ${shortDate(m.sub_end)}` : (m.phone?.replace('+91', '') ?? m.email ?? <NoValue />)}
            menu={<span className={plainContact}><ContactIcons phone={m.phone} name={name(m)} text={waText(m)} only="whatsapp" /></span>}
            status={state(m, week).label === 'Active' ? undefined : state(m, week).label === 'Ending soon' ? { label: 'Ending', tone: 'warn' } : state(m, week)}
          />
        ))}
      </RowGroup>
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </>
  )
}

/** Everyone at the gym: the counts, one search that matches anything, then the filters in view. */
export function ReceptionMembersPage() {
  const list = useMemberList()
  const { directory, fingerIds } = list
  const sessions = useSessions()
  const selection = useSelection()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('name')
  const [today] = useState(todayIst)
  const panel = useMemberPanel(true)
  const inside = useMemo(() => new Set((sessions.data ?? []).filter((x) => x.status === 'ACTIVE').map((x) => x.member_user_id)), [sessions.data])

  const week = addDays(today, 7)
  const matches = (m: Member, f: Filter) =>
    f === 'all' ? true
    : f === 'ending' ? m.sub_status === 'ACTIVE' && !!m.sub_end && m.sub_end <= week
    : f === 'expired' ? m.sub_status === 'EXPIRED'
    : f === 'noplan' ? !m.sub_status
    : m.inside
  const all: Member[] = list.rows.map((m) => ({ ...m, inside: inside.has(m.user_id) }))
  const count = (f: Filter) => all.filter((m) => matches(m, f)).length
  const widest = directory.data ? String(all.length) : '00'

  return (
    <>
      <PageHead title="Members" actions={[{ label: 'Register member', Icon: Plus, onClick: () => openRegister('MEMBER') }]} />
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {COUNTS.map((c) => (
          <Block
            key={c.id} tone={c.tone} label={c.label} fit={widest} loading={directory.isPending}
            figure={directory.data ? String(count(c.id)) : '–'}
            note={filter === c.id && c.id !== 'all' ? 'Showing' : undefined}
            onOpen={() => setFilter((f) => (f === c.id ? 'all' : c.id))}
          />
        ))}
      </div>
      <DataToolbar
        search={list.q}
        onSearch={list.setQ}
        placeholder="Search anything about a member"
        status={{ value: filter === 'noplan' ? 'noplan' : 'all', onChange: (v) => setFilter(v as Filter), options: [{ value: 'all', label: 'All' }, { value: 'noplan', label: 'No plan', count: count('noplan') }] }}
        action={<button type="button" aria-pressed={selection.selecting} onClick={selection.toggle} className="h-12 rounded-full bg-secondary px-4 text-base font-bold aria-pressed:bg-accent aria-pressed:text-accent-foreground lg:hidden">Select</button>}
        filters={
          <>
            {list.filters}
            <FilterPick label="Sort by" usual="name" value={sort} options={[...SORTS]} onChange={setSort} />
            {(list.filtered || filter !== 'all') && <ClearFilters onClick={() => { list.clear(); setFilter('all') }} />}
          </>
        }
      />
      <div onClickCapture={panel.onClickCapture}>
        <QueryList skeleton={<TableSkeleton toolbar={false} phoneList cols={6} />} query={directory} emptyTitle="No members yet">
          {() => (
            <List
              gym={gym}
              selection={selection}
              week={week}
              ids={fingerIds.data}
              rows={all.filter((m) => matches(m, filter)).sort((a, b) =>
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
