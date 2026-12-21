import { ArrowsClockwise, Barbell, Bell, CalendarBlank, ChatCircle, Megaphone, Receipt, WarningCircle, type Icon } from '@phosphor-icons/react'
import { useNavigate } from 'react-router'
import { ListCard, ListRow } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { useState } from 'react'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { useClearNotifications, useDeleteNotification, useMarkAllRead, useMarkRead, useNotifications } from './api'
import { agoShort } from './dates'
import { btn } from '@/components/shared/styles'

type Note = NonNullable<ReturnType<typeof useNotifications>['data']>[number]

/** One icon per kind of notification (notification_type, set by the server), so a row says what it is before it is read. */
const KIND: [RegExp, Icon][] = [
  [/^complaint/, WarningCircle],
  [/^chat/, ChatCircle],
  [/^appointment/, CalendarBlank],
  [/^trainer/, Barbell],
  [/^invoice/, Receipt],
  [/^(membership|renewal)/, ArrowsClockwise],
  [/^post/, Megaphone],
]
const iconFor = (type: string | null) => KIND.find(([re]) => re.test(type ?? ''))?.[1] ?? Bell

/** One notification, all of it on show: an icon for its kind, title, time, the whole message. Unread: orange icon, bold.
 *  Tapping it marks it read and, when it points at a page in the app, opens that page. */
function NoteRow({ n }: { n: Note }) {
  const markRead = useMarkRead()
  const remove = useDeleteNotification()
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
  const Kind = iconFor(n.notification_type)
  const body = (
    <div className="flex gap-3">
      <span aria-hidden="true" className={`relative grid size-10 shrink-0 place-items-center rounded-full ${unread ? 'bg-accent text-accent-foreground' : 'bg-secondary text-muted-foreground'}`}>
        <Kind size={20} weight={unread ? 'fill' : 'regular'} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-3">
          <p className={`min-w-0 flex-1 text-base leading-snug ${unread ? 'font-bold' : 'font-medium text-muted-foreground'}`}>
            {unread && <span className="sr-only">Unread: </span>}{n.title}
          </p>
          <span className="shrink-0 text-sm text-[var(--text-muted)] tabular-nums">{agoShort(n.created_at)}</span>
        </div>
        {n.body && <p className={`mt-1 whitespace-pre-wrap text-sm leading-relaxed ${unread ? 'text-foreground' : 'text-muted-foreground'}`}>{n.body}</p>}
      </div>
    </div>
  )
  return (
    <ListRow className="!py-4" swipe={{ label: 'Delete', side: 'right', danger: true, instant: true, onAction: () => remove.mutate(n.id) }}>
      {tappable ? (
        <button type="button" onClick={open} className="block w-full rounded-md text-left">{body}</button>
      ) : body}
    </ListRow>
  )
}

export default function NotificationsPage() {
  const query = useNotifications()
  const markAll = useMarkAllRead()
  const clear = useClearNotifications()
  const [askClear, setAskClear] = useState(false)
  const total = query.data?.length ?? 0
  const unread = (query.data ?? []).filter((n) => !n.read_at).length

  return (
    <>
      {/* Phones: the title takes the row, the two actions sit under it on the left. Wider: side by side. */}
      <div className="mb-4 flex flex-col items-start sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <h1 className="text-4xl font-black">Notifications</h1>
        {total > 0 && (
          <div className="-ml-3 flex items-center gap-2 sm:ml-0">
            {unread > 0 && (
              <button type="button" onClick={() => markAll.mutate()} disabled={markAll.isPending} className={btn('quiet', 'sm')}>
                Mark all read
              </button>
            )}
            <button type="button" onClick={() => setAskClear(true)} disabled={clear.isPending} className={btn('quiet', 'sm')}>
              Clear all
            </button>
          </div>
        )}
      </div>
      <ConfirmSheet
        open={askClear}
        title="Clear all notifications?"
        body={`All ${total} are deleted for good.`}
        confirmLabel={`Clear ${total}`}
        danger
        pending={clear.isPending}
        onConfirm={() => { clear.mutate(); setAskClear(false) }}
        onClose={() => setAskClear(false)}
      />
      {clear.isError && <p role="alert" className="mb-4 text-base text-[var(--danger)]">Couldn&apos;t clear them. Try again.</p>}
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
