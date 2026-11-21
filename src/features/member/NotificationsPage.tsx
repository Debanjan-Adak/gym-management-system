import { Bell, Checks } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, IconAction, ListCard, ListItem } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatAgo, formatDateTime } from '@/lib/format'
import { useMarkAllRead, useMarkRead, useNotifications } from './api'

type Tab = 'all' | 'unread'

export default function NotificationsPage() {
  const query = useNotifications()
  const markRead = useMarkRead()
  const markAll = useMarkAllRead()
  const [tab, setTab] = useState<Tab>('all')
  const all = query.data ?? []
  const unreadCount = all.filter((n) => !n.read_at).length

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Notifications</h1>
      <QueryList query={query} emptyTitle="You're all caught up">
        {(rows) => {
          const shown = tab === 'unread' ? rows.filter((n) => !n.read_at) : rows
          return (
            <ListCard
              title="Your notifications"
              actions={
                <IconAction label="Mark all as read" onClick={() => markAll.mutate()} disabled={unreadCount === 0 || markAll.isPending}>
                  <Checks size={22} aria-hidden="true" />
                </IconAction>
              }
              tabs={
                <FilterTabs
                  label="Filter notifications"
                  value={tab}
                  onChange={setTab}
                  tabs={[{ id: 'all', label: 'View all', count: rows.length }, { id: 'unread', label: 'Unread', count: unreadCount }]}
                />
              }
              empty={shown.length === 0 ? 'Nothing unread' : undefined}
            >
              {shown.map((n) => {
                const unread = !n.read_at
                // A notification may carry an in-app page to open (for example the owner's chat records page).
                const data = n.data as { link?: unknown } | null
                const link = typeof data?.link === 'string' && /^\/[a-z]/.test(data.link) ? data.link : null
                return (
                  <ListItem
                    key={n.id}
                    avatar={<Avatar><Bell size={22} weight={unread ? 'fill' : 'regular'} /></Avatar>}
                    who={<span className={unread ? '' : 'font-medium text-muted-foreground'}>{n.title}</span>}
                    date={formatDateTime(n.created_at)}
                    ago={formatAgo(n.created_at)}
                    unread={unread}
                    content={n.body}
                  >
                    {link && (
                      <Link to={link} className="inline-flex h-10 w-fit items-center rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground">
                        Open
                      </Link>
                    )}
                    {unread && (
                      <button
                        disabled={markRead.isPending}
                        onClick={() => markRead.mutate(n.id)}
                        className="h-10 w-fit rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50"
                      >
                        Mark read
                      </button>
                    )}
                  </ListItem>
                )
              })}
            </ListCard>
          )
        }}
      </QueryList>
    </>
  )
}
