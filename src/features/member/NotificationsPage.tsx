import { useNavigate } from 'react-router'
import { ListCard, ListRow } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { useMarkAllRead, useMarkRead, useNotifications } from './api'
import { agoShort } from './dates'

type Note = NonNullable<ReturnType<typeof useNotifications>['data']>[number]

/** One notification, all of it on show: title, time, the whole message. Unread is bold with a dot.
 *  Tapping it marks it read and, when it points at a page in the app, opens that page. */
function NoteRow({ n }: { n: Note }) {
  const markRead = useMarkRead()
  const navigate = useNavigate()
  const unread = !n.read_at
  // A notification may carry an in-app page to open (for example the owner's chat records page).
  const data = n.data as { link?: unknown } | null
  const link = typeof data?.link === 'string' && /^\/[a-z]/.test(data.link) ? data.link : null
  const tappable = unread || !!link
  const open = () => {
    if (unread) markRead.mutate(n.id)
    if (link) navigate(link)
  }
  const body = (
    <>
      <div className="flex items-baseline gap-3">
        {unread && <span className="size-2.5 shrink-0 self-center rounded-full bg-accent" aria-label="Unread" />}
        <p className={`min-w-0 flex-1 text-base leading-snug ${unread ? 'font-bold' : 'font-medium text-muted-foreground'}`}>{n.title}</p>
        <span className="shrink-0 text-sm text-[var(--text-muted)] tabular-nums">{agoShort(n.created_at)}</span>
      </div>
      {n.body && <p className={`mt-1 whitespace-pre-wrap text-sm leading-relaxed ${unread ? 'text-foreground' : 'text-muted-foreground'} ${unread ? 'pl-[1.375rem]' : ''}`}>{n.body}</p>}
    </>
  )
  return (
    <ListRow className="!py-4">
      {tappable ? (
        <button type="button" onClick={open} className="block w-full rounded-md text-left">{body}</button>
      ) : body}
    </ListRow>
  )
}

export default function NotificationsPage() {
  const query = useNotifications()
  const markAll = useMarkAllRead()
  const unread = (query.data ?? []).filter((n) => !n.read_at).length

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Notifications</h1>
        {unread > 0 && (
          <button type="button" onClick={() => markAll.mutate()} disabled={markAll.isPending} className="h-12 shrink-0 rounded-full px-3 text-sm font-semibold text-accent disabled:opacity-50">
            Mark all read
          </button>
        )}
      </div>
      <QueryList query={query} emptyTitle="You're all caught up">
        {(rows) => (
          <ListCard>
            {rows.map((n) => <NoteRow key={n.id} n={n} />)}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
