import { ArrowsClockwise, Barbell, Bell, CalendarBlank, ChatCircle, CheckCircle, Checks, Circle, EnvelopeSimpleOpen, Megaphone, Receipt, Selection, Trash, WarningCircle, type Icon } from '@phosphor-icons/react'
import { useNavigate } from 'react-router'
import { PageHead } from '@/components/kit/PageHead'
import { RowGroup } from '@/components/kit/RowGroup'
import type { RoundAction } from '@/components/kit/RoundButton'
import { ListRow, Pager, usePaged } from '@/components/shared/ListCard'
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Sheet } from '@/components/shared/Sheet'
import { useClearNotifications, useDeleteNotification, useDeleteNotifications, useMarkAllRead, useMarkRead, useNotifications } from './api'
import { agoShort, todayIST } from './dates'
import { noteLine, sameText } from './note-line'
import { btn } from '@/components/shared/styles'
import { buzz } from '@/lib/motion'
import { useBackCloses } from '@/lib/useBackCloses'
import { formatDateTime } from '@/lib/format'
import { useWide } from '@/lib/useWide'
import { PushSettings } from '@/features/push/PushSettings'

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

/** One notification: an icon for its kind, title, time and one short line. Unread: orange icon, bold. Tapping it marks it read,
 *  then opens the page it points at, or else the whole message when the row shows less. Holding it starts picking rows;
 *  while picking, a tap ticks or unticks it and nothing else happens. */
function NoteRow({ n, picked, onHold, onToggle, onRead }: { n: Note; picked: Set<string> | null; onHold: (id: string) => void; onToggle: (id: string) => void; onRead: (n: Note) => void }) {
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
  const line = noteLine(n.notification_type, n.title, n.body)
  // The screen's width decides whether the line is cut, so it is measured.
  const [lineEl, setLineEl] = useState<HTMLParagraphElement | null>(null)
  const [cut, setCut] = useState(false)
  useEffect(() => {
    if (!lineEl) return
    const watch = new ResizeObserver(() => setCut(lineEl.scrollWidth > lineEl.clientWidth))
    watch.observe(lineEl)
    return () => watch.disconnect()
  }, [lineEl, line])
  const more = !!n.body && line !== null && (cut || !sameText(line, n.body))
  const tappable = unread || !!link || more
  const open = () => {
    if (unread) markRead.mutate(n.id)
    if (link) navigate(link)
    else if (more) onRead(n)
  }
  const Kind = iconFor(n.notification_type)
  const fade = 'col-start-1 row-start-1 transition-[opacity,scale] duration-[140ms] starting:scale-75 starting:opacity-0 motion-reduce:transition-none'
  const body = (
    <div className="flex items-center gap-3">
      {selecting ? (
        // The tick takes the icon's place and size, so nothing moves.
        <span aria-hidden="true" className="grid size-7 shrink-0">
          <Circle size={28} className={`${fade} text-muted-foreground ${on ? 'scale-75 opacity-0' : ''}`} />
          <CheckCircle size={28} weight="fill" className={`${fade} text-accent ${on ? '' : 'scale-75 opacity-0'}`} />
        </span>
      ) : <Kind size={28} weight="fill" aria-hidden="true" className={`shrink-0 ${unread ? 'text-accent' : 'text-muted-foreground'}`} />}
      {/* Phone: title and time, the line under them; with large text the time drops under the title. PC: the app's row, the time at the end of both lines. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <p className={`line-clamp-4 min-w-0 flex-1 basis-28 text-base leading-snug lg:col-start-1 lg:line-clamp-1 lg:leading-6 ${unread ? 'font-bold' : 'font-medium text-muted-foreground'}`}>
          {unread && <span className="sr-only">Unread: </span>}{n.title}
        </p>
        <span className="text-base text-[var(--text-muted)] tabular-nums lg:col-start-2 lg:row-span-2 lg:row-start-1">{agoShort(n.created_at)}</span>
        {line && <p ref={setLineEl} className="min-w-0 basis-full truncate text-base leading-6 text-muted-foreground lg:col-start-1">{line}</p>}
      </div>
    </div>
  )
  return (
    // On a PC the same surface, corner and side room as every other list row (kit Row).
    <ListRow className="lg:!rounded-[var(--radius-md)] lg:!bg-[var(--tile-ink)] lg:!px-4" swipe={{ label: 'Delete', side: 'right', danger: true, instant: true, off: selecting, onAction: () => remove.mutate(n.id) }}>
      {/* Reaches over the row's padding, so the whole row can be held and ticked. */}
      <div
        {...hold}
        {...(selecting && {
          role: 'checkbox', 'aria-checked': on, tabIndex: 0, onClick: () => onToggle(n.id),
          onKeyDown: (e: React.KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onToggle(n.id) } },
        })}
        className={`-mx-3 -my-3 flex min-h-16 select-none items-center gap-2 rounded-[1.25rem] px-3 py-2 [-webkit-touch-callout:none] lg:-mx-4 lg:min-h-[4.5rem] lg:rounded-[var(--radius-md)] lg:py-3 lg:pl-4 ${selecting ? '' : 'lg:pr-2'} ${selecting ? 'cursor-pointer' : ''} ${on ? 'bg-accent/15' : ''}`}
      >
        <div className="min-w-0 flex-1">
          {tappable && !selecting ? (
            // Stretched over the whole row, as every other list row is clickable to its edges.
            <button type="button" onClick={open} className="block w-full rounded-md text-left after:absolute after:inset-0">{body}</button>
          ) : body}
        </div>
        {/* A PC cannot swipe with a mouse easily: the same delete, in view. Its press must not start a hold or a pull. */}
        {!selecting && (
          <button type="button" aria-label={`Delete: ${n.title}`} onPointerDown={(e) => e.stopPropagation()} onClick={() => remove.mutate(n.id)}
            className="relative z-10 hidden size-12 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-[var(--danger)] lg:grid">
            <Trash size={20} weight="fill" aria-hidden="true" />
          </button>
        )}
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
      <RowGroup title={title} action={action}>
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
  // The notification whose whole message is on show. It stays set while its window slides out.
  const [reading, setReading] = useState<{ note: Note; open: boolean } | null>(null)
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
  const pick = { picked, onHold: (id: string) => setPicked((p) => new Set(p).add(id)), onToggle: toggle, onRead: (note: Note) => setReading({ note, open: true }) }
  const total = rows.length
  const unread = rows.filter((n) => !n.read_at).length
  const today = todayIST()
  const isToday = (n: Note) => istDay(n.created_at) === today
  // On a phone the title row is full, so this sits on the first group's heading line.
  const markRead: RoundAction | undefined = unread > 0 ? { label: 'Mark all read', Icon: EnvelopeSimpleOpen, onClick: () => markAll.mutate() } : undefined
  const headAction = wide || selecting ? undefined : markRead

  return (
    <div>
      <PageHead
        title={selecting ? `${count} selected` : 'Notifications'}
        cancel={selecting ? { label: 'Cancel selection', onClick: stopPicking } : undefined}
        actions={selecting ? [
          count === total
            ? { label: 'Clear selection', Icon: Selection, onClick: () => setPicked(new Set()) }
            : { label: 'Select all', Icon: Checks, onClick: () => setPicked(new Set(rows.map((n) => n.id))) },
          ...(count > 0 ? [{ label: 'Delete selected', words: 'Delete', danger: true, Icon: Trash, onClick: () => setAskDelete(true) }] : []),
        ] : [
          ...(wide && markRead ? [{ ...markRead, words: markRead.label }] : []),
          ...(total > 0 ? [{ label: 'Clear all', words: 'Clear all', Icon: Trash, onClick: () => setAskClear(true) }] : []),
        ]}
      />
      {/* For the keyboard, which cannot hold or swipe a row: out of sight until it has focus. */}
      {!selecting && total > 0 && (
        <div className="sr-only focus-within:not-sr-only">
          <div className="flex justify-end pb-2">
            <button type="button" className={btn('secondary', 'lg')} onClick={() => { setPicked(new Set()); requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('[role=checkbox]')?.focus()) }}>Select</button>
          </div>
        </div>
      )}
      <p role="status" className="sr-only">{selecting ? `${count} selected` : ''}</p>
      {!selecting && <PushSettings />}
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
        : query.isLoadingError ? (
          <div role="alert" className="kit-tone-ink kit-card flex flex-col items-start gap-3 rounded-[var(--radius-lg)] p-4">
            <p className="text-base font-semibold">Couldn’t load. Try again.</p>
            <button type="button" onClick={() => query.refetch()} className={btn('secondary', 'lg')}>Try again</button>
          </div>
        ) : total === 0 ? <RowGroup title="Today" empty="No notifications yet" />
          : (
            // Picking: a sideways swipe over the list must not go back a page.
            <div ref={list} data-no-swipe={selecting || undefined} className="flex flex-col gap-2">
              <Notes title="Today" rows={rows.filter(isToday)} action={headAction} {...pick} />
              <Notes title="Earlier" rows={rows.filter((n) => !isToday(n))} action={rows.some(isToday) ? undefined : headAction} {...pick} />
            </div>
          )}
      <Sheet open={!!reading?.open} onClose={() => setReading((r) => r && { ...r, open: false })} title={reading?.note.title ?? ''} wrapTitle>
        {reading && (
          <>
            <p className="text-base text-muted-foreground">{formatDateTime(reading.note.created_at)}</p>
            <p className="mt-2 whitespace-pre-wrap break-words text-base leading-6">{reading.note.body}</p>
          </>
        )}
      </Sheet>
    </div>
  )
}
