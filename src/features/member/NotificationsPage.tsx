import { QueryList } from '@/components/shared/QueryState'
import { formatDate } from '@/lib/format'
import { useMarkRead, useNotifications } from './api'

export default function NotificationsPage() {
  const query = useNotifications()
  const markRead = useMarkRead()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Notifications</h1>
      <QueryList query={query} emptyTitle="You're all caught up." emptyHint="New updates from the gym will show here.">
        {(rows) => (
          <ul className="flex flex-col gap-[var(--tile-gap)]">
            {rows.map((n) => {
              const unread = !n.read_at
              return (
                <li key={n.id} className="cv-auto rounded-[var(--radius-lg)] border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className={unread ? 'font-extrabold' : 'font-medium text-muted-foreground'}>{n.title}</h2>
                    {unread && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
                  </div>
                  {n.body && <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>}
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-xs text-[var(--text-faint)]">{formatDate(n.created_at)}</span>
                    {unread && (
                      <button disabled={markRead.isPending} onClick={() => markRead.mutate(n.id)} className="rounded-full border px-4 text-xs">
                        Mark read
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </QueryList>
    </>
  )
}
