import { useState } from 'react'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { QueryList } from '@/components/shared/QueryState'
import { formatAgo, formatDateTime } from '@/lib/format'
import { useMarkRead, useNotifications } from './api'

type Tab = 'all' | 'unread'

export default function NotificationsPage() {
  const query = useNotifications()
  const markRead = useMarkRead()
  const [tab, setTab] = useState<Tab>('all')
  const all = query.data ?? []
  const unreadCount = all.filter((n) => !n.read_at).length

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Notifications</h1>
      {all.length > 0 && (
        <div className="mb-4">
          <FilterTabs
            label="Filter notifications"
            value={tab}
            onChange={setTab}
            tabs={[{ id: 'all', label: 'All', count: all.length }, { id: 'unread', label: 'Unread', count: unreadCount }]}
          />
        </div>
      )}
      <QueryList query={query} emptyTitle="You're all caught up">
        {(rows) => {
          const shown = tab === 'unread' ? rows.filter((n) => !n.read_at) : rows
          return (
            <div className="rounded-[var(--radius-lg)] border bg-card px-4 lg:px-6">
              {shown.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Nothing unread</p>}
              <ul className="divide-y divide-dashed divide-border">
                {shown.map((n) => {
                  const unread = !n.read_at
                  return (
                    <li key={n.id} className="cv-auto py-4">
                      <div className="flex items-start justify-between gap-3">
                        <h2 className={unread ? 'font-bold' : 'font-medium text-muted-foreground'}>{n.title}</h2>
                        {unread && <span className="mt-2 size-2 shrink-0 rounded-full bg-[var(--success)]" aria-label="Unread" />}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-3 text-xs text-[var(--text-faint)]">
                        <span>{formatDateTime(n.created_at)}</span>
                        <span>{formatAgo(n.created_at)}</span>
                      </div>
                      {n.body && <p className="mt-2 rounded-lg bg-secondary p-3 text-sm">{n.body}</p>}
                      {unread && (
                        <button
                          disabled={markRead.isPending}
                          onClick={() => markRead.mutate(n.id)}
                          className="mt-3 h-9 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50"
                        >
                          Mark read
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        }}
      </QueryList>
    </>
  )
}
