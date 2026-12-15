import { CaretDown, CaretUp, CaretUpDown, WhatsappLogo } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Avatar, Pager, rowActionBtn, usePaged } from '@/components/shared/ListCard'
import { shortDate } from '@/lib/short'
import { classLabel, idLabel, type DirectoryRow } from '../staff/members-api'
import { formatMinutes } from './ist'

type Key = 'name' | 'plan' | 'ends' | 'seen' | 'visits' | 'time' | 'status'
type Stat = { visits: number; total_minutes: number; last_visit: string | null }

/** Members as a table on wide screens: a column per fact, a sort button on every header, tags for status. Narrower screens keep the rows. */
export function MembersTable({ rows, stats, inside, fingerIds, daysLeft, remind, ago }: {
  rows: DirectoryRow[]
  stats: Map<string, Stat>
  inside: Set<string>
  fingerIds: Map<string, number[]> | undefined
  daysLeft: (m: DirectoryRow) => number | null
  remind: (m: DirectoryRow, left: number) => string | null
  ago: (iso: string) => string
}) {
  const [sort, setSort] = useState<{ key: Key; dir: 'asc' | 'desc' } | null>(null)
  const status = (m: DirectoryRow) => (inside.has(m.user_id) ? 'In gym' : classLabel(m))
  const sorted = useMemo(() => {
    if (!sort) return rows
    const m = sort.dir === 'asc' ? 1 : -1
    const name = (r: DirectoryRow) => r.full_name ?? r.email ?? ''
    const num = (f: (r: DirectoryRow) => number) => (a: DirectoryRow, b: DirectoryRow) => m * (f(a) - f(b))
    const by: Record<Key, (a: DirectoryRow, b: DirectoryRow) => number> = {
      name: (a, b) => m * name(a).localeCompare(name(b)),
      plan: (a, b) => m * (a.sub_plan ?? '').localeCompare(b.sub_plan ?? ''),
      ends: (a, b) => m * (a.sub_end ?? '').localeCompare(b.sub_end ?? ''),
      seen: (a, b) => m * (stats.get(a.user_id)?.last_visit ?? '').localeCompare(stats.get(b.user_id)?.last_visit ?? ''),
      visits: num((r) => stats.get(r.user_id)?.visits ?? 0),
      time: num((r) => stats.get(r.user_id)?.total_minutes ?? 0),
      status: (a, b) => m * status(a).localeCompare(status(b)),
    }
    return [...rows].sort(by[sort.key])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort, stats, inside])
  const paged = usePaged(sorted)
  const flip = (key: Key) => setSort((s) => (s?.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' || key === 'plan' || key === 'status' ? 'asc' : 'desc' }))
  const Th = ({ k, children, right }: { k: Key; children: string; right?: boolean }) => (
    <th scope="col" aria-sort={sort?.key === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={`px-3 py-4 font-bold ${right ? 'text-right' : ''}`}>
      <button type="button" onClick={() => flip(k)} className={`inline-flex items-center gap-1 rounded-full px-2 py-1 hover:bg-foreground/10 ${sort?.key === k ? 'text-foreground' : ''}`}>
        {children}
        {sort?.key === k ? (sort.dir === 'asc' ? <CaretUp size={14} weight="bold" aria-hidden="true" /> : <CaretDown size={14} weight="bold" aria-hidden="true" />) : <CaretUpDown size={14} aria-hidden="true" />}
      </button>
    </th>
  )
  return (
    <div className="hidden lg:block">
      <table className="w-full text-left text-[0.9375rem]">
        <caption className="sr-only">Members</caption>
        <thead className="text-base font-bold text-foreground [&_th]:bg-secondary [&_th:first-child]:rounded-l-full [&_th:last-child]:rounded-r-full [&_th:first-child]:pl-6 [&_th:last-child]:pr-6">
          <tr>
            <Th k="name">Member</Th><th scope="col" className="px-3 py-4 font-bold">Phone</th>
            <Th k="plan">Plan</Th><Th k="ends">Ends</Th><Th k="seen">Last visit</Th>
            <Th k="visits" right>Visits</Th><Th k="time" right>Time</Th><Th k="status">Status</Th>
          </tr>
        </thead>
        <tbody>
          {paged.rows.map((m) => {
            const st = stats.get(m.user_id)
            const name = m.full_name ?? m.email ?? 'Member'
            const cls = classLabel(m)
            const left = daysLeft(m)
            const wa = left !== null && left <= 7 ? remind(m, left) : null
            const id = idLabel(fingerIds?.get(m.user_id))
            const dot = inside.has(m.user_id) || cls === 'Active' ? (left !== null && left <= 7 && !inside.has(m.user_id) ? 'bg-[var(--warning,#f5b400)]' : 'bg-[var(--success)]') : cls === 'Expired' || cls === 'Blocked' ? 'bg-[var(--danger)]' : 'bg-muted-foreground'
            return (
              <tr key={m.user_id} className="[&>td:first-child]:rounded-l-3xl [&>td:last-child]:rounded-r-3xl hover:[&>td]:bg-foreground/5">
                <td className="py-4 pl-4 pr-3">
                  <Link to={m.user_id} className="flex items-center gap-3">
                    <span className="relative">
                      <Avatar name={name} path={m.avatar_path} />
                      <span aria-hidden="true" className={`absolute bottom-0 right-0 size-3 rounded-full border-2 border-background ${dot}`} />
                    </span>
                    <span className="min-w-0"><span className="block truncate font-bold">{name}</span><span className="block truncate text-sm text-muted-foreground">{m.email ?? id}</span></span>
                  </Link>
                </td>
                <td className="px-3 py-4 tabular-nums">{m.phone ? <a href={`tel:${m.phone}`} className="hover:underline">{m.phone}</a> : <span className="text-muted-foreground">Not saved</span>}</td>
                <td className="px-3 py-4">{m.sub_plan ?? <span className="text-muted-foreground">No plan</span>}</td>
                <td className="px-3 py-4 tabular-nums">{m.sub_end ? shortDate(m.sub_end) : '–'}</td>
                <td className="px-3 py-4 text-muted-foreground">{st?.last_visit ? ago(st.last_visit) : 'Not yet'}</td>
                <td className="px-3 py-4 text-right font-semibold tabular-nums">{st?.visits ?? 0}</td>
                <td className="px-3 py-4 text-right tabular-nums">{formatMinutes(st?.total_minutes ?? 0)}</td>
                <td className="py-4 pl-3 pr-4">
                  <span className="flex items-center gap-2">
                    <span className="text-muted-foreground">{inside.has(m.user_id) ? 'In gym' : cls === 'Active' && left !== null && left <= 7 ? `Ending in ${left}d` : cls}</span>
                    {wa && (
                      <a href={wa} target="_blank" rel="noreferrer" aria-label={`Send ${name} a renewal reminder on WhatsApp`} className={rowActionBtn}>
                        <WhatsappLogo size={18} weight="bold" aria-hidden="true" />Remind
                      </a>
                    )}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="px-6"><Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} /></div>
    </div>
  )
}
