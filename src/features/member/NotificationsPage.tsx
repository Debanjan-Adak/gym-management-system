import { ArrowsClockwise, Barbell, Bell, CalendarBlank, ChatCircle, Checks, Megaphone, Receipt, Trash, WarningCircle, type Icon } from '@phosphor-icons/react'
import { useNavigate } from 'react-router'
import { PageHead } from '@/components/kit/PageHead'
import { RowGroup } from '@/components/kit/RowGroup'
import { ListRow, Pager, usePaged } from '@/components/shared/ListCard'
import { useState } from 'react'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { useClearNotifications, useDeleteNotification, useMarkAllRead, useMarkRead, useNotifications } from './api'
import { agoShort, todayIST } from './dates'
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
      <Kind size={28} weight="fill" aria-hidden="true" className={`shrink-0 ${unread ? 'text-accent' : 'text-muted-foreground'}`} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-3">
          <p className={`min-w-0 flex-1 text-base leading-snug ${unread ? 'font-bold' : 'font-medium text-muted-foreground'}`}>
            {unread && <span className="sr-only">Unread: </span>}{n.title}
          </p>
          <span className="shrink-0 text-base text-[var(--text-muted)] tabular-nums">{agoShort(n.created_at)}</span>
        </div>
        {n.body && <p className={`mt-1 whitespace-pre-wrap text-base leading-6 ${unread ? 'text-foreground' : 'text-muted-foreground'}`}>{n.body}</p>}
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

const istDay = (at: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(at))

/** One card of notifications, ten at a time. */
function Notes({ title, rows }: { title: string; rows: Note[] }) {
  const paged = usePaged(rows)
  if (rows.length === 0) return null
  return (
    <div>
      <RowGroup title={title} count={rows.length}>
        {paged.rows.map((n) => <NoteRow key={n.id} n={n} />)}
      </RowGroup>
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </div>
  )
}

export default function NotificationsPage() {
  const query = useNotifications()
  const markAll = useMarkAllRead()
  const clear = useClearNotifications()
  const [askClear, setAskClear] = useState(false)
  const rows = query.data ?? []
  const total = rows.length
  const unread = rows.filter((n) => !n.read_at).length
  const today = todayIST()

  return (
    <div className="max-lg:[&>header>div:first-child]:pr-[var(--bell-room,3.5rem)]">
      <PageHead title="Notifications" actions={[
        ...(unread > 0 ? [{ label: 'Mark all read', Icon: Checks, onClick: () => markAll.mutate() }] : []),
        ...(total > 0 ? [{ label: 'Clear all', Icon: Trash, onClick: () => setAskClear(true) }] : []),
      ]} />
      <ConfirmSheet
        open={askClear}
        title="Clear all notifications?"
        body={`Deletes all ${total}.`}
        confirmLabel={`Clear ${total}`}
        danger
        pending={clear.isPending}
        onConfirm={() => { clear.mutate(); setAskClear(false) }}
        onClose={() => setAskClear(false)}
      />
      {clear.isError && <p role="alert" className="mb-4 text-base text-[var(--danger)]">Couldn’t clear. Try again.</p>}
      {query.isPending ? <RowGroup title="Today" loading skeletonRows={4} />
        : query.isError ? (
          <div role="alert" className="kit-tone-ink kit-card flex flex-col items-start gap-3 rounded-[var(--radius-lg)] p-4">
            <p className="text-base font-semibold">Couldn’t load. Try again.</p>
            <button type="button" onClick={() => query.refetch()} className={btn('secondary', 'lg')}>Try again</button>
          </div>
        ) : total === 0 ? <RowGroup title="Today" empty="No notifications yet" />
          : (
            // PC: today beside earlier, across the page; one group alone takes the whole width.
            <div className="flex flex-col gap-2 lg:flex-row lg:gap-4 lg:[&>*]:min-w-0 lg:[&>*]:flex-1">
              <Notes title="Today" rows={rows.filter((n) => istDay(n.created_at) === today)} />
              <Notes title="Earlier" rows={rows.filter((n) => istDay(n.created_at) !== today)} />
            </div>
          )}
    </div>
  )
}
