import { Plus } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Block, PageHead, RowGroup, type Tone } from '@/components/kit'
import { DataToolbar } from '@/components/shared/DataTable'
import { FilterPick } from '@/components/shared/FilterChips'
import { QueryList } from '@/components/shared/QueryState'
import { TableSkeleton } from '@/components/shared/Skeleton'
import { btn } from '@/components/shared/styles'
import { waHref } from '@/lib/contact'
import { useGymProfile } from '@/features/public/api'
import { openRegister } from '@/features/staff/windows'
import { useSessions } from '../owner/api'
import { addDays, planDaysLeft, todayIst } from '../owner/ist'
import { useMemberPanel, useWide } from '../owner/MemberPanel'
import { MembersTable } from '../owner/MembersTable'
import { SelectionBar, useSelection } from '../staff/AddToGroup'
import { planText } from '../staff/comms/wa-text'
import { MemberCards } from '../staff/MemberCards'
import type { DirectoryRow } from '../staff/members-api'
import { MemberFilters, useMemberList } from '../staff/members-filter'

type Filter = 'all' | 'ending' | 'expired' | 'noplan' | 'inside'
const COUNTS: { id: Filter; label: string; tone: Tone }[] = [
  { id: 'all', label: 'Members', tone: 'orange' },
  { id: 'ending', label: 'Ending', tone: 'lilac' },
  { id: 'expired', label: 'Expired', tone: 'pink' },
  { id: 'inside', label: 'Inside now', tone: 'yellow' },
]
const STATUS: [Filter, string][] = [['all', 'All members'], ['ending', 'Ending soon'], ['expired', 'Expired'], ['noplan', 'No plan'], ['inside', 'Inside now']]
// Visit counts and times are the owner's: the desk's table leaves those columns out.
const HIDDEN = new Set(['seen', 'visits', 'time'])
const NO_STATS = new Map<string, never>()

/** Everyone at the gym, laid out as the owner's list is: search, status, Filters. */
export function ReceptionMembersPage() {
  const list = useMemberList()
  const { directory, fingerIds } = list
  const sessions = useSessions()
  const selection = useSelection()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const [filter, setFilter] = useState<Filter>('all')
  const [today] = useState(todayIst)
  const panel = useMemberPanel(true)
  const wide = useWide()
  const inside = useMemo(() => new Set((sessions.data ?? []).filter((x) => x.status === 'ACTIVE').map((x) => x.member_user_id)), [sessions.data])

  const week = addDays(today, 7)
  const matches = (m: DirectoryRow, f: Filter) =>
    f === 'all' ? true
    : f === 'ending' ? m.sub_status === 'ACTIVE' && !!m.sub_end && m.sub_end <= week
    : f === 'expired' ? m.sub_status === 'EXPIRED'
    : f === 'noplan' ? !m.sub_status
    : inside.has(m.user_id)
  const count = (f: Filter) => list.rows.filter((m) => matches(m, f)).length
  const shown = list.ranked(list.rows.filter((m) => matches(m, filter)).sort((a, b) =>
    filter === 'ending' ? (a.sub_end ?? '9999').localeCompare(b.sub_end ?? '9999') : (a.full_name ?? a.email ?? '').localeCompare(b.full_name ?? b.email ?? '')))
  const widest = directory.data ? String(list.rows.length) : '00'

  return (
    <>
      <PageHead title="Members" />
      {wide && (
        <div className="mb-4 grid grid-cols-4 gap-2">
          {COUNTS.map((c) => (
            <Block key={c.id} tone={c.tone} label={c.label} fit={widest} loading={directory.isPending}
              figure={directory.data ? String(count(c.id)) : '–'} onOpen={() => setFilter((f) => (f === c.id ? 'all' : c.id))} />
          ))}
        </div>
      )}
      <DataToolbar
        search={list.q}
        onSearch={list.setQ}
        placeholder="Name or ID"
        action={wide && <button type="button" onClick={() => openRegister('MEMBER')} className={btn('primary', 'lg')}><Plus weight="bold" aria-hidden="true" />Add member</button>}
        filters={
          <>
            <FilterPick label="Status" usual="all" value={filter} onChange={setFilter} options={STATUS.map(([value, label]) => ({ value, label: value === 'all' ? label : `${label} (${count(value)})` }))} />
            <MemberFilters list={list} shown={shown.length} />
          </>
        }
      />
      <QueryList skeleton={wide ? <TableSkeleton toolbar={false} cols={6} /> : <RowGroup title="Members" loading skeletonRows={5} />} query={directory} emptyTitle="No members yet">
        {() => wide ? (
          // Under 1280px the phone column goes and long names are cut, or Status and the row menu sit off the screen. Call stays in the row menu.
          <div onClickCapture={panel.onClickCapture} className="max-xl:[&_td:nth-child(3)]:hidden max-xl:[&_th:nth-child(3)]:hidden max-xl:[&_td_.truncate]:max-w-56">
            <MembersTable csv={false} hidden={HIDDEN} stats={NO_STATS} selection={selection} onOpen={panel.open} empty="No one matches" rows={shown} inside={inside} fingerIds={fingerIds.data}
              daysLeft={(m) => (m.sub_end ? planDaysLeft(m.sub_end) : null)} ago={() => ''} remind={(m, n) => waHref(m.phone, planText(m.full_name, m.sub_plan, n, gym))} />
          </div>
        ) : (
          <>
            <SelectionBar members={shown.filter((m) => selection.picked.has(m.user_id))} onClear={selection.clear} />
            <MemberCards rows={shown} ids={fingerIds.data} selection={selection} inside={inside} gym={gym} />
          </>
        )}
      </QueryList>
      {panel.element}
    </>
  )
}
