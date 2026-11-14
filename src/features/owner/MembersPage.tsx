import { QueryList } from '@/components/shared/QueryState'
import { formatDate } from '@/lib/format'
import { useDirectory, useMembers, useSessions } from './api'

const SUB_STATUS: Record<string, string> = {
  ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', PENDING_PAYMENT: 'Awaiting payment', EXPIRED: 'Expired', CANCELLED: 'Cancelled',
}

export default function MembersPage() {
  const query = useMembers()
  const directory = useDirectory()
  const sessions = useSessions()
  const inside = new Set((sessions.data ?? []).filter((x) => x.status === 'ACTIVE').map((x) => x.member_user_id))
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Members</h1>
      <QueryList query={query} emptyTitle="No members yet." emptyHint="Members appear here once their accounts are created.">
        {(rows) => (
          <ul className="flex flex-col gap-[var(--tile-gap)]">
            {rows.map((m) => {
              const person = directory.data?.get(m.user_id)
              const sub = m.subscription
              return (
                <li key={m.user_id} className="cv-auto rounded-[var(--radius-lg)] border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate font-extrabold">{person?.full_name ?? person?.email ?? 'Member'}</h2>
                      {person?.full_name && <p className="truncate text-xs text-muted-foreground">{person.email}</p>}
                    </div>
                    {inside.has(m.user_id) && <span className="shrink-0 rounded-full bg-[var(--success)] px-3 py-1 text-xs font-semibold text-black">In the gym</span>}
                    {m.status === 'SUSPENDED' && <span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs">Suspended</span>}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {sub ? `${sub.plan_name_snapshot} · ${SUB_STATUS[sub.status] ?? sub.status} · ends ${formatDate(`${sub.end_date}T00:00:00+05:30`)}` : 'No membership'}
                  </p>
                </li>
              )
            })}
          </ul>
        )}
      </QueryList>
    </>
  )
}
