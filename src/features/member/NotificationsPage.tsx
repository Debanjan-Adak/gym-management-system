import { ArrowsClockwise, Barbell, Bell, CalendarBlank, ChatCircle, CheckCircle, Checks, Circle, Megaphone, Receipt, Selection, SelectionAll, Trash, WarningCircle, type Icon } from '@phosphor-icons/react'
import { useNavigate } from 'react-router'
import { PageHead } from '@/components/kit/PageHead'
import { RowGroup } from '@/components/kit/RowGroup'
import type { RoundAction } from '@/components/kit/RoundButton'
import { ListRow, Pager, usePaged } from '@/components/shared/ListCard'
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { useClearNotifications, useDeleteNotification, useDeleteNotifications, useMarkAllRead, useMarkRead, useNotifications } from './api'
import { agoShort, todayIST } from './dates'
import { btn } from '@/components/shared/styles'
import { buzz } from '@/lib/motion'
import { useBackCloses } from '@/lib/useBackCloses'
import { useWide } from '@/lib/useWide'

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

const HOLD_MS = 450

/** Press and hold, finger or mouse. More than 10px of movement or a scroll calls it off, and the click that follows a hold is
 *  swallowed, so a hold never also opens the row. */
function useHold(onHold: () => void) {
  const stop = useRef(() => {})
  const held = useRef(false)
  const touch = useRef(false)
  useEffect(() => () => stop.current(), [])
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      stop.current()
      held.current = false
      touch.current = e.pointerType !== 'mouse'
      if (e.button !== 0 || !e.isPrimary) return
      const { clientX: x, clientY: y } = e
      // The row gives a little while held (the same look as a row with a hold menu, index.css).
      const row = e.currentTarget.closest('li')
      if (row) { row.dataset.hold = ''; row.dataset.holding = '' }
      const move = (m: globalThis.PointerEvent) => { if (Math.hypot(m.clientX - x, m.clientY - y) > 10) stop.current() }
      const end = () => stop.current()
      // On the window: a pull on the row captures the pointer, and then the row's content hears no more of it.
      const events = [['pointermove', move], ['pointerup', end], ['pointercancel', end], ['scroll', end]] as const
      events.forEach(([name, fn]) => window.addEventListener(name, fn as EventListener, true))
      const timer = window.setTimeout(() => { held.current = true; stop.current(); buzz(); onHold() }, HOLD_MS)
      stop.current = () => {
        clearTimeout(timer)
        if (row) delete row.dataset.holding
        events.forEach(([name, fn]) => window.removeEventListener(name, fn as EventListener, true))
      }
    },
    // The browser's own long-press menu; a right click keeps its menu.
    onContextMenu: (e: MouseEvent) => { if (touch.current || held.current) e.preventDefault() },
    onClickCapture: (e: MouseEvent) => { if (held.current && e.detail !== 0) { e.preventDefault(); e.stopPropagation() } held.current = false },
  }
}

/** One notification, all of it on show: an icon for its kind, title, time, the whole message. Unread: orange icon, bold.
 *  Tapping it marks it read and, when it points at a page in the app, opens that page. Holding it starts picking rows;
 *  while picking, a tap ticks or unticks it and nothing else happens. */
function NoteRow({ n, picked, onHold, onToggle }: { n: Note; picked: Set<string> | null; onHold: (id: string) => void; onToggle: (id: string) => void }) {
  const selecting = picked !== null
  const on = !!picked?.has(n.id)
  const hold = useHold(() => onHold(n.id))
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
  const fade = 'col-start-1 row-start-1 transition-[opacity,scale] duration-[140ms] starting:scale-75 starting:opacity-0 motion-reduce:transition-none'
  const body = (
    <div className="flex gap-3">
      {selecting ? (
        // The tick takes the icon's place and size, so nothing moves.
        <span aria-hidden="true" className="grid size-7 shrink-0">
          <Circle size={28} className={`${fade} text-muted-foreground ${on ? 'scale-75 opacity-0' : ''}`} />
          <CheckCircle size={28} weight="fill" className={`${fade} text-accent ${on ? '' : 'scale-75 opacity-0'}`} />
        </span>
      ) : <Kind size={28} weight="fill" aria-hidden="true" className={`shrink-0 ${unread ? 'text-accent' : 'text-muted-foreground'}`} />}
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
    <ListRow className="!py-4" swipe={{ label: 'Delete', side: 'right', danger: true, instant: true, off: selecting, onAction: () => remove.mutate(n.id) }}>
      {/* Reaches over the row's padding, so the whole row can be held and ticked. */}
      <div
        {...hold}
        {...(selecting && {
          role: 'checkbox', 'aria-checked': on, tabIndex: 0, onClick: () => onToggle(n.id),
          onKeyDown: (e: React.KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onToggle(n.id) } },
        })}
        className={`-mx-3 -my-4 select-none rounded-[1.25rem] px-3 py-4 [-webkit-touch-callout:none] ${selecting ? 'cursor-pointer' : ''} ${on ? 'bg-accent/15' : ''}`}
      >
        {tappable && !selecting ? (
          <button type="button" onClick={open} className="block w-full rounded-md text-left">{body}</button>
        ) : body}
      </div>
    </ListRow>
  )
}

const istDay = (at: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(at))

/** One card of notifications, ten at a time. */
function Notes({ title, rows, action, ...pick }: { title: string; rows: Note[]; action?: RoundAction } & Omit<Parameters<typeof NoteRow>[0], 'n'>) {
  const paged = usePaged(rows)
  if (rows.length === 0) return null
  return (
    <div>
      <RowGroup title={title} count={rows.length} action={action}>
        {paged.rows.map((n) => <NoteRow key={n.id} n={n} {...pick} />)}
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
  const removeMany = useDeleteNotifications()
  const wide = useWide()
  // The ticked rows while picking; null when not picking.
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const [askDelete, setAskDelete] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const rows = query.data ?? []
  // A ticked notification that has gone meanwhile (deleted elsewhere) is dropped; with none left, picking ends.
  if (picked?.size) {
    const live = rows.filter((n) => picked.has(n.id))
    if (live.length !== picked.size) setPicked(live.length ? new Set(live.map((n) => n.id)) : null)
  }
  const selecting = picked !== null
  const count = picked?.size ?? 0
  if (askDelete && count === 0) setAskDelete(false)
  const stopPicking = () => { setPicked(null); setAskDelete(false) }
  const toggle = (id: string) => {
    const next = new Set(picked)
    if (!next.delete(id)) next.add(id)
    setPicked(next.size ? next : null)
  }
  // The phone's or browser's back leaves picking, not the page; with the question open it only closes the question.
  useBackCloses(selecting, () => {
    if (askDelete) { setAskDelete(false); return true }
    stopPicking()
    return false
  })
  useEffect(() => {
    if (!selecting) return
    // An open window (the question) takes Escape first; the page is inert then.
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.getElementById('root')?.inert) setPicked(null) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [selecting])
  const pick = { picked, onHold: (id: string) => setPicked((p) => new Set(p).add(id)), onToggle: toggle }
  const total = rows.length
  const unread = rows.filter((n) => !n.read_at).length
  const today = todayIST()
  const isToday = (n: Note) => istDay(n.created_at) === today
  // On a phone the title row is full, so this sits on the first group's heading line.
  const markRead: RoundAction | undefined = unread > 0 ? { label: 'Mark all read', Icon: Checks, onClick: () => markAll.mutate() } : undefined
  const headAction = wide || selecting ? undefined : markRead

  return (
    <div>
      <PageHead
        title={selecting ? `${count} selected` : 'Notifications'}
        cancel={selecting ? { label: 'Cancel selection', onClick: stopPicking } : undefined}
        // On a PC there is room for a button that starts picking without a hold.
        calendar={wide && !selecting && total > 0 ? (
          <button type="button" className={btn('secondary', 'lg')} onClick={() => { setPicked(new Set()); requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('[role=checkbox]')?.focus()) }}>Select</button>
        ) : undefined}
        actions={selecting ? [
          count === total
            ? { label: 'Clear selection', Icon: Selection, onClick: () => setPicked(new Set()) }
            : { label: 'Select all', Icon: SelectionAll, onClick: () => setPicked(new Set(rows.map((n) => n.id))) },
          ...(count > 0 ? [{ label: 'Delete selected', words: 'Delete', danger: true, Icon: Trash, onClick: () => setAskDelete(true) }] : []),
        ] : [
          ...(wide && markRead ? [markRead] : []),
          ...(total > 0 ? [{ label: 'Clear all', words: 'Clear all', Icon: Trash, onClick: () => setAskClear(true) }] : []),
        ]}
      />
      <p role="status" className="sr-only">{selecting ? `${count} selected` : ''}</p>
      <ConfirmSheet
        open={askDelete && count > 0}
        title={`Delete ${count} ${count === 1 ? 'notification' : 'notifications'}?`}
        body="This can’t be undone."
        confirmLabel={`Delete ${count}`}
        danger
        onConfirm={() => { removeMany.mutate([...(picked ?? [])]); stopPicking() }}
        onClose={() => setAskDelete(false)}
      />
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
            // Picking: a sideways swipe over the list must not go back a page.
            <div ref={list} data-no-swipe={selecting || undefined} className="flex flex-col gap-2 lg:flex-row lg:gap-4 lg:[&>*]:min-w-0 lg:[&>*]:flex-1">
              <Notes title="Today" rows={rows.filter(isToday)} action={headAction} {...pick} />
              <Notes title="Earlier" rows={rows.filter((n) => !isToday(n))} action={rows.some(isToday) ? undefined : headAction} {...pick} />
            </div>
          )}
    </div>
  )
}
