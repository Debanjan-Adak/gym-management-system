import { useInfiniteQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { PageHead, RowGroup } from '@/components/kit'
import { SelectField } from '@/components/shared/Field'
import { Avatar } from '@/components/shared/ListCard'
import { btn } from '@/components/shared/styles'
import { Unavailable } from '@/components/shared/Unavailable'
import { Spinner } from '@/components/ui/spinner'
import { shortTime } from '@/lib/short'
import { supabase } from '@/lib/supabase/client'
import { details, sentence } from './activity'
import { useDirectory, useStaff } from './api'
import { addDays, todayIst } from './ist'

const PAGE = 50
const dayOf = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(iso))
const dayName = (d: string) => d === todayIst() ? 'Today' : d === addDays(todayIst(), -1) ? 'Yesterday'
  : new Date(`${d}T12:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: d.slice(0, 4) === todayIst().slice(0, 4) ? undefined : 'numeric', timeZone: 'Asia/Kolkata' })

/** Who did what, to whom and when, newest first. */
export default function ChangeLogPage() {
  const [actor, setActor] = useState('')
  const staff = useStaff()
  const directory = useDirectory()
  const team = [...new Set((staff.data ?? []).map((r) => r.user_id))]
    .map((id) => ({ id, name: directory.data?.get(id)?.full_name ?? directory.data?.get(id)?.email ?? 'Staff' }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const log = useInfiniteQuery({
    queryKey: ['owner', 'activity', actor],
    initialPageParam: '',
    queryFn: async ({ pageParam }) => {
      // p_before goes back exactly as it came: a re-parsed date loses microseconds and skips rows.
      const { data, error } = await supabase.rpc('owner_activity_log', { p_limit: PAGE, p_actor: actor || undefined, p_before: pageParam || undefined })
      if (error) throw error
      return data
    },
    // A page can hold more than the limit (rows of one moment stay together).
    getNextPageParam: (last) => (last.length >= PAGE ? last[last.length - 1].created_at : undefined),
  })
  const rows = [...new Map((log.data?.pages.flat() ?? []).map((r) => [r.id, r])).values()]
  const days = new Map<string, typeof rows>()
  for (const r of rows) days.set(dayOf(r.created_at), [...(days.get(dayOf(r.created_at)) ?? []), r])
  return (
    <>
      <PageHead title="Change log" />
      <div className="mb-4 lg:max-w-xs">
        <SelectField label="Person" value={actor} onChange={(e) => setActor(e.target.value)}>
          <option value="">Everyone</option>
          {team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </SelectField>
      </div>
      {log.isError && !log.data ? <Unavailable error={log.error} onRetry={() => void log.refetch()} />
        : log.isPending ? <RowGroup title="Today" loading />
        : rows.length === 0 ? <p className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4 text-base">No changes yet</p>
        : (
          <div className="flex flex-col gap-4">
            {[...days].map(([day, list]) => (
              <RowGroup key={day} title={dayName(day)}>
                {list.map((r) => (
                  // Not a kit Row: a sentence is read in full, never cut.
                  <li key={r.id} className="kit-tone-ink kit-card flex items-center gap-3 rounded-[var(--radius-md)] p-4">
                    <Avatar name={r.actor_name} path={directory.data?.get(r.actor_id)?.avatar_path} />
                    <p className="min-w-0 flex-1 break-words text-base font-[600] leading-6">{sentence(r)}{details(r) && <span className="block font-normal">{details(r)}</span>}<span className="kit-note block font-normal">{shortTime(r.created_at)}</span></p>
                  </li>
                ))}
              </RowGroup>
            ))}
            {log.hasNextPage && <button type="button" disabled={log.isFetchingNextPage} onClick={() => void log.fetchNextPage()} className={btn('secondary', 'lg', 'self-center')}>{log.isFetchingNextPage ? <><Spinner />Loading…</> : 'Load more'}</button>}
            {log.isFetchNextPageError && <p role="alert" className="text-center text-base text-[var(--danger)]">Couldn’t load more. Try again.</p>}
          </div>
        )}
    </>
  )
}
