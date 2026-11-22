import { Bell, CaretDown, Checks } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, IconAction, ListCard, ListRow } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { useMarkAllRead, useMarkRead, useNotifications } from './api'
import { agoShort } from './dates'

type Tab = 'all' | 'unread'
type Note = NonNullable<ReturnType<typeof useNotifications>['data']>[number]

/** One notification: title and the start of the message on a single line; tap to read it all and act on it. */
function NoteRow({ n }: { n: Note }) {
  const markRead = useMarkRead()
  const [open, setOpen] = useState(false)
  const unread = !n.read_at
  // A notification may carry an in-app page to open (for example the owner's chat records page).
  const data = n.data as { link?: unknown } | null
  const link = typeof data?.link === 'string' && /^\/[a-z]/.test(data.link) ? data.link : null
  const expandable = !!n.body || !!link || unread
  const head = (
    <div className="flex min-h-11 items-center gap-3">
      <Avatar><Bell size={22} weight={unread ? 'fill' : 'regular'} /></Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <p className={`min-w-0 leading-snug ${unread ? 'font-semibold' : 'font-medium text-muted-foreground'}`}>{n.title}</p>
          {unread && <span className="ml-auto size-2 shrink-0 rounded-full bg-[var(--success)]" aria-label="Unread" />}
        </div>
        <p className="mt-0.5 truncate text-xs text-[var(--text-faint)]">{agoShort(n.created_at)}{n.body && !open ? ` · ${n.body}` : ''}</p>
      </div>
      {expandable && <CaretDown size={16} aria-hidden="true" className={`shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />}
    </div>
  )
  return (
    <ListRow className="!py-3">
      {expandable ? (
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="block w-full rounded-md text-left">{head}</button>
      ) : head}
      {open && (
        <div className="mt-2 flex flex-col gap-3 pl-14">
          {n.body && <p className="whitespace-pre-wrap text-sm">{n.body}</p>}
          <div className="flex flex-wrap gap-2">
            {link && (
              <Link to={link} className="inline-flex h-10 items-center rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground">Open</Link>
            )}
            {unread && (
              <button disabled={markRead.isPending} onClick={() => markRead.mutate(n.id)} className="h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50">
                Mark read
              </button>
            )}
          </div>
        </div>
      )}
    </ListRow>
  )
}

export default function NotificationsPage() {
  const query = useNotifications()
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
              title="Inbox"
              subtitle={unreadCount > 0 ? `${unreadCount} unread` : 'All read'}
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
              {shown.map((n) => <NoteRow key={n.id} n={n} />)}
            </ListCard>
          )
        }}
      </QueryList>
    </>
  )
}
