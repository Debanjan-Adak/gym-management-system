import { useSearchParams } from 'react-router'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatDays } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { useMemberClasses } from './dashboard-api'

// Members by state, opened from the dashboard tiles: /owner/members/list?show=active | expired | inactive | blocked | ends-0-3 | ends-4-7 | ends-8-15

type Row = NonNullable<ReturnType<typeof useMemberClasses>['data']>[number]
const SHOWS = {
  all: { label: 'All', test: () => true },
  active: { label: 'Active', test: (r: Row) => r.member_class === 'active' },
  expired: { label: 'Expired', test: (r: Row) => r.member_class === 'expired' },
  inactive: { label: 'Never joined a plan', test: (r: Row) => r.member_class === 'inactive' },
  blocked: { label: 'Blocked', test: (r: Row) => r.member_class === 'blocked' },
  'ends-0-3': { label: 'Ends in 0–3 days', test: (r: Row) => r.days_left !== null && r.days_left >= 0 && r.days_left <= 3 },
  'ends-4-7': { label: 'Ends in 4–7 days', test: (r: Row) => r.days_left !== null && r.days_left >= 4 && r.days_left <= 7 },
  'ends-8-15': { label: 'Ends in 8–15 days', test: (r: Row) => r.days_left !== null && r.days_left >= 8 && r.days_left <= 15 },
} as const
type Show = keyof typeof SHOWS
const STATE_TABS: Show[] = ['all', 'active', 'expired', 'inactive', 'blocked']
const ENDS_TABS: Show[] = ['ends-0-3', 'ends-4-7', 'ends-8-15']

const CLASS_LABEL: Record<string, string> = { active: 'Active', expired: 'Expired', inactive: 'No plan yet', blocked: 'Blocked', waiting: 'Plan not started' }

function endsText(r: Row) {
  if (r.days_left === null || !r.end_date) return r.plan_name ?? 'No plan yet'
  if (r.days_left === 0) return `${r.plan_name} · ends today`
  return `${r.plan_name} · ends in ${formatDays(r.days_left)}`
}

export default function MemberListPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('show') ?? 'all'
  const show: Show = raw in SHOWS ? (raw as Show) : 'all'
  const classes = useMemberClasses()
  const all = classes.data ?? []
  const tabs = ENDS_TABS.includes(show) ? ENDS_TABS : STATE_TABS
  const setShow = (s: Show) => setParams({ show: s }, { replace: true })

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">{ENDS_TABS.includes(show) ? 'Plans ending soon' : 'Members'}</h1>
      <div className="mb-4 overflow-x-auto">
        <FilterTabs label="Show members" value={show} onChange={setShow} tabs={tabs.map((t) => ({ id: t, label: SHOWS[t].label, count: all.filter(SHOWS[t].test).length }))} />
      </div>
      <QueryList query={classes} emptyTitle="No members yet">
        {(rows) => {
          const list = rows.filter(SHOWS[show].test).sort((a, b) =>
            ENDS_TABS.includes(show) ? (a.days_left ?? 0) - (b.days_left ?? 0) : (a.full_name ?? '').localeCompare(b.full_name ?? ''),
          )
          return (
            <ListCard empty={list.length === 0 ? 'No members here' : undefined}>
              {list.map((r) => (
                <CompactRow
                  key={r.user_id}
                  to={`/owner/members/${r.user_id}`}
                  avatar={<Avatar name={r.full_name} />}
                  title={r.full_name ?? 'Member'}
                  tag={<RowTag tone={r.member_class === 'expired' || r.member_class === 'blocked' ? 'warn' : r.member_class === 'active' ? 'good' : 'neutral'}>{CLASS_LABEL[r.member_class] ?? r.member_class}</RowTag>}
                  meta={r.member_class === 'expired' && r.end_date ? `${r.plan_name} · ended ${shortDate(r.end_date)}` : endsText(r)}
                />
              ))}
            </ListCard>
          )
        }}
      </QueryList>
    </>
  )
}
