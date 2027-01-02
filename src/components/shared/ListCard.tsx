import { Trend } from './Trend'
import { CaretLeft, CaretRight, User } from '@phosphor-icons/react'
import { Photo } from '@/components/shared/Photo'
import { isMoney } from '@/lib/format'
import { usePhotoUrl } from '@/features/staff/members-api'
import { ContactIcons } from './ContactIcons'
import { DotText } from './Figure'
import { TILE_LABEL, TILE_LOADING } from './StatTile'
import { Children, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import { gsap, calm, DUR, EASE_IN_OUT, EASE_OUT } from '@/lib/motion'
import { btn, tagCls, type Tone } from './styles'

// The one list style for every list in the app, modelled on the notifications card: a rounded dark panel with an optional
// header (title, small icon actions, tabs), then rows as separate rounded grey bars. A row is an avatar, a line of
// "name action target", the date on the left and the time ago on the right, and an optional shaded message block.

/** Rows per page in every list, on every screen size. */
export const PAGE_SIZE = 10

/** Splits a list into pages of `size` and keeps the page in range when the list changes (a filter or search). */
export function usePaged<T>(items: T[], fixed?: number) {
  const size = fixed ?? PAGE_SIZE
  const [page, setPage] = useState(0)
  // A new filter, search or tab changes the count: start again from page 1.
  const [seen, setSeen] = useState(items.length)
  if (seen !== items.length) { setSeen(items.length); setPage(0) }
  const pages = Math.max(1, Math.ceil(items.length / size))
  const at = Math.min(page, pages - 1)
  return { rows: items.slice(at * size, at * size + size), page: at, pages, total: items.length, size, setPage }
}

/** "Prev · Page 2 of 7 · Next" under a list. Hidden when everything fits on one page. */
export function Pager({ page, pages, total, size, onPage }: { page: number; pages: number; total: number; size: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null
  const from = page * size + 1
  const to = Math.min(total, from + size - 1)
  // Tight sides on a phone, or Next sticks out of a card with its own padding.
  const pageBtn = btn('secondary', 'lg', 'shrink-0 gap-1 max-lg:!px-3')
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-2 pt-3">
      <button type="button" onClick={() => onPage(page - 1)} disabled={page === 0} className={pageBtn}>
        <CaretLeft size={16} weight="bold" aria-hidden="true" />Prev
      </button>
      <p className="whitespace-nowrap text-center text-sm tabular-nums text-muted-foreground" aria-live="polite">
        <span className="font-semibold text-foreground">{from}–{to}</span> of {total}
        <span className="block text-sm">Page {page + 1} of {pages}</span>
      </p>
      <button type="button" onClick={() => onPage(page + 1)} disabled={page >= pages - 1} className={pageBtn}>
        Next<CaretRight size={16} weight="bold" aria-hidden="true" />
      </button>
    </nav>
  )
}

export function ListCard({ children, empty, title, subtitle, actions, tabs, className = '', pageSize }: {
  children: ReactNode; empty?: string; title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; tabs?: ReactNode; className?: string
  /** Rows per page (default 10); 0 shows every row. */
  pageSize?: number
}) {
  const all = Children.toArray(children)
  const paged = usePaged(all, pageSize === 0 ? Math.max(1, all.length) : pageSize)
  const top = useRef<HTMLDivElement>(null)
  const go = (p: number) => {
    paged.setPage(p)
    // Back to the top of the list, so the new page starts where the eye is.
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  return (
    <div ref={top} className={`list-card scroll-mt-4 ${className}`}>
      {(title || actions || tabs) && (
        <div className="flex flex-col gap-3 pb-3">
          {(title || actions) && (
            <div className="flex min-h-10 items-center justify-between gap-3">
              {title && (
                <div className="min-w-0">
                  <h2 className="text-lg font-extrabold leading-none">{title}</h2>
                  {subtitle && <p className="mt-2 truncate text-sm text-muted-foreground tabular-nums">{subtitle}</p>}
                </div>
              )}
              {actions && <div className="ml-auto flex items-center gap-1">{actions}</div>}
            </div>
          )}
          {tabs && <div className="min-w-0">{tabs}</div>}
        </div>
      )}
      {empty && <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>}
      {/* Keyed by page, so a new page fades in and reads as new rows, not a flicker. */}
      <ul key={paged.page} className={`flex flex-col gap-2 ${paged.page > 0 ? 'page-in' : ''}`}>{paged.rows}</ul>
      {pageSize !== 0 && <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={go} />}
    </div>
  )
}

/** A small round icon button for a card header (for example "Mark all read" or "Export"). */
export function IconAction({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} disabled={disabled} className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground disabled:opacity-40">
      {children}
    </button>
  )
}

/** Avatar fills, one per person, picked from the name so a person keeps their colour on every screen. Ink on top (all pass 4.5:1). */
const AVATAR_TONES = ['--ref-orange', '--ref-lilac', '--ref-pink', '--ref-yellow', '--ref-blue']
const toneFor = (seed: string) => AVATAR_TONES[[...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % AVATAR_TONES.length]
const initials = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean)
  return (([...(words[0] ?? '')][0] ?? '') + (words.length > 1 ? [...words[words.length - 1]][0] : '')).toUpperCase()
}

/** A round person marker, the same on every row: their photo, else their initials on a colour of their own; or the icon passed in on the orange.
 *  The one grid cell is held to the circle: otherwise a tall photo makes its row taller and spills out below. */
export function Avatar({ name, children, big, path, zoom }: { name?: string | null; children?: ReactNode; big?: boolean; path?: string | null; /** A tap opens the picture large. Not inside a row that opens something. */ zoom?: boolean }) {
  const url = usePhotoUrl(path)
  const photo = url.data
  // Someone with a photo waits on a quiet placeholder, not on initials that then swap for a face.
  const waiting = !children && !!path && !url.isError
  const seed = name?.trim()
  const letters = seed ? initials(seed) : ''
  const fill = waiting ? 'var(--surface-2)' : `var(${seed ? toneFor(seed) : '--ref-orange'})`
  return (
    <span aria-hidden={zoom && photo ? undefined : true} style={{ background: fill }} className={`avatar grid shrink-0 grid-cols-1 grid-rows-1 place-items-center overflow-hidden rounded-full text-[var(--occ-fg)] ${big ? 'size-24 text-4xl lg:size-28' : 'size-11 text-base'} font-extrabold`}>
      {children ?? (waiting ? photo && <Photo zoom={zoom} src={photo} alt="" width={big ? 112 : 44} height={big ? 112 : 44} loading={big ? undefined : 'lazy'} className="size-full rounded-full object-cover" /> : letters || <User size={big ? 56 : 24} weight="fill" />)}
    </span>
  )
}

/** The number a list row is about (money, a duration, a count), one style in every list: plain bold numerals, centred
 *  against the name and the line under it. `suffix` is a small word after it ("/mo"). The dot font stays on the big tiles. */
export function Amount({ value, suffix, owed }: { value: string; suffix?: string; /** Money still owed: danger text instead of money green. */ owed?: boolean }) {
  return (
    <span className={`amount whitespace-nowrap text-lg font-extrabold tabular-nums lg:text-xl ${owed ? 'text-destructive' : isMoney(value) ? 'money' : ''}`}>
      {value}
      {suffix && <span className="ml-1 text-sm font-semibold text-muted-foreground">{suffix}</span>}
    </span>
  )
}

/** Pulling a row left shows its one destructive or quick action (the same action also lives in the row's menu, so keyboards do not need the swipe). */
/** A swipeable row slides straight under the finger and uncovers a flat strip with the action's name. Past 40% of the width
 *  (or a quick flick) it slides the rest of the way out and the action runs; let go earlier and it slides back. A delete that
 *  happens at once (instant) then closes the gap; any other action slides the row back in. */
export type RowSwipe = { label: string; onAction: () => void; danger?: boolean; /** The action removes the row at once: after it slides out, the row closes. */ instant?: boolean; /** Which way to pull. Default left; 'right' for a positive action such as Done. */ side?: 'left' | 'right'; /** No pulling for now (rows being picked); the row keeps its place and shape. */ off?: boolean }

export function ListRow({ children, className = '', swipe }: { children: ReactNode; className?: string; swipe?: RowSwipe }) {
  const root = useRef<HTMLLIElement>(null)
  const face = useRef<HTMLDivElement>(null)
  const stamp = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; t: number; moved: boolean } | null>(null)
  const dragEnd = useRef(0)
  const dir = swipe?.side === 'right' ? 1 : -1
  // Rows below a removed row, lifted by transform while the gap closes; cleared in the same commit that removes the row.
  const lifted = useRef<HTMLElement[]>([])
  useLayoutEffect(() => () => { if (lifted.current.length) gsap.set(lifted.current, { clearProps: 'transform' }) }, [])
  const width = () => face.current?.offsetWidth ?? 320
  /** Put the row at x; the strip behind shows only on the action's side. */
  const place = (x: number) => {
    gsap.set(face.current, { x })
    gsap.set(stamp.current, { opacity: x * dir > 0 ? 1 : 0 })
  }
  const home = () => gsap.to(face.current, { x: 0, duration: calm() ? 0 : DUR.move, ease: EASE_OUT, onComplete: () => place(0) })
  const fly = () => {
    const w = width()
    const done = () => swipe?.onAction()
    if (calm()) { place(0); done(); return }
    const tl = gsap.timeline()
    tl.to(face.current, { x: dir * w, duration: 0.2, ease: EASE_OUT })
    if (swipe?.instant) {
      // Close the gap with transforms (no height or margin): the rows below move up by the row's height plus the gap.
      const li = root.current
      const below: HTMLElement[] = []
      for (let n = li?.nextElementSibling; n; n = n.nextElementSibling) below.push(n as HTMLElement)
      const lift = li && below[0] ? below[0].getBoundingClientRect().top - li.getBoundingClientRect().top : 0
      lifted.current = below
      tl.to(li, { opacity: 0, duration: DUR.press, ease: EASE_OUT })
      if (below.length) tl.to(below, { y: -lift, duration: DUR.move, ease: EASE_IN_OUT }, '<')
      tl.call(done)
    } else {
      tl.call(done)
      tl.to(face.current, { x: 0, duration: DUR.move, ease: EASE_OUT, delay: 0.15, onComplete: () => place(0) })
    }
  }
  // A pull that had begun when swiping was switched off is dropped.
  const off = !!swipe?.off
  useLayoutEffect(() => { if (off && start.current) { start.current = null; home() } }, [off])
  /** Finger lifted, or the browser took the touch over: decide from where the card is now. A cancel never snaps the card back mid-pull. */
  const release = () => {
    const s = start.current
    start.current = null
    if (!s?.moved || !swipe) return
    dragEnd.current = performance.now()
    const x = Number(gsap.getProperty(face.current, 'x')) * dir
    const flick = x / Math.max(1, performance.now() - s.t) > 0.6
    if (x > width() * 0.4 || (flick && x > 40)) fly(); else home()
  }
  if (!swipe) return <li className={`cv-auto rounded-[1.25rem] bg-[var(--surface-2)] px-3 py-3 ${className}`}>{children}</li>
  return (
    <li ref={root} data-swipe-row="" className="relative rounded-[1.25rem]">
      <div
        ref={stamp}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className={`pointer-events-none absolute inset-0 flex items-center rounded-[1.25rem] px-6 text-base font-bold ${dir === 1 ? 'justify-start' : 'justify-end'} ${swipe.danger ? 'bg-[var(--danger)] text-black' : 'bg-accent text-accent-foreground'}`}
      >{swipe.label}</div>
      <div
        ref={face}
        style={{ touchAction: 'pan-y', willChange: 'transform', userSelect: 'none', WebkitUserDrag: 'none' } as React.CSSProperties}
        className={`relative rounded-[1.25rem] bg-[var(--surface-2)] px-3 py-3 ${className}`}
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={(e) => { if (off || (e.pointerType === 'mouse' && e.button !== 0)) return; gsap.killTweensOf(face.current); start.current = { x: e.clientX - Number(gsap.getProperty(face.current, 'x')), t: performance.now(), moved: false } }}
        onPointerMove={(e) => {
          const s = start.current
          if (!s) return
          const dx = e.clientX - s.x
          if (!s.moved && Math.abs(dx) < 8) return
          if (!s.moved) { s.t = performance.now(); try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ } }
          s.moved = true
          // The wrong way barely moves, so the card feels attached to a direction.
          place(dx * dir >= 0 ? dx : dx * 0.15)
        }}
        onPointerUp={release}
        onPointerCancel={release}
        // A drag is not a tap: keep it from following the row's link.
        onClickCapture={(e) => { if (start.current?.moved || performance.now() - dragEnd.current < 120 || Math.abs(Number(gsap.getProperty(face.current, 'x'))) > 4) { e.preventDefault(); e.stopPropagation() } }}
      >
        {children}
      </div>
    </li>
  )
}

/** A row in the notifications style. `who` is bold, `action` muted, `target` bold again. `aside` sits at the top right
 *  (an unread dot, a tag or a figure). `content` goes in a shaded block, `children` below it (buttons). */
export function ListItem({ avatar, who, action, target, date, ago, aside, unread, content, to, children }: {
  avatar: ReactNode; who: ReactNode; action?: ReactNode; target?: ReactNode; date?: ReactNode; ago?: ReactNode
  aside?: ReactNode; unread?: boolean; content?: ReactNode; to?: string; children?: ReactNode
}) {
  const body = (
    <div className="flex gap-3">
      {avatar}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 text-base leading-snug">
              <span className="font-semibold">{who}</span>
              {action && <span className="text-muted-foreground"> {action} </span>}
              {target && <span className="font-semibold">{target}</span>}
            </p>
            {aside ?? (unread && <span className="mt-2 size-2 shrink-0 rounded-full bg-[var(--success)]" aria-label="Unread" />)}
          </div>
          {(date || ago) && (
            <div className="mt-1 flex items-center justify-between gap-2 text-xs text-[var(--text-faint)]">
              <span>{date}</span>
              <span>{ago}</span>
            </div>
          )}
        </div>
        {content && <div className="rounded-lg bg-secondary p-3 text-sm">{content}</div>}
        {children}
      </div>
    </div>
  )
  return <ListRow>{to ? <Link to={to} className="row-link block">{body}</Link> : body}</ListRow>
}

/**
 * The data-list row, phone first: avatar, then the name over a muted line of at most two lines that wraps, and ONE value on
 * the right (the number the list is about, e.g. visit length or the sort metric). An optional small tag sits in that right
 * column, under the value; where the right end is taken (`phone` icons, or an `action` with no value) it follows the name.
 * Never a paragraph; details live on the item's own page.
 */
export function CompactRow({ avatar, title, tag, meta, value, to, below, action, phone, onSelect, selected, swipe }: {
  avatar?: ReactNode; title: ReactNode; tag?: ReactNode; meta?: ReactNode; value?: ReactNode; to?: string; below?: ReactNode
  /** On a row that is a person: their number, for the call and WhatsApp icons at the row's right end. Pass null when there is none. */
  phone?: string | null
  /** One button for the row (Approve, Remind). It sits at the row's right end, outside the row link, never on a line of its own. */
  action?: ReactNode
  /** The row can be picked (put a name in a preview). Pair it with `action` for any button, which sits outside the pick area. */
  onSelect?: () => void
  selected?: boolean
  /** Pull the row left to reveal one action (Delete). */
  swipe?: RowSwipe
}) {
  // The right end is already taken (contact icons, or a button with no figure), so the tag follows the name.
  const inline = phone !== undefined || (!!action && value == null)
  const body = (
    <div className="flex min-h-11 items-center gap-3">
      {avatar}
      <div className="min-w-0 flex-1">
        <p className="min-w-0 break-words font-bold leading-snug">
          {title}
          {inline && tag && <span className="ml-2 inline-flex align-middle">{tag}</span>}
        </p>
        {meta && <p className={`mt-1 text-sm font-medium [overflow-wrap:anywhere] text-[var(--text-muted)] ${phone !== undefined ? 'line-clamp-3' : 'line-clamp-2'}`}>{meta}</p>}
        {/* On phones the figure sits under the text, so the name and the two icons keep the width. */}
        {phone !== undefined && value != null && <div className="mt-1 lg:hidden">{value}</div>}
      </div>
      {/* The value and the tag are their own column, centred against the whole row. */}
      {phone === undefined
        ? (value != null || (tag && !inline)) && <div className="flex shrink-0 flex-col items-end gap-1 text-right">{value}{!inline && tag}</div>
        : value != null && <div className="shrink-0 text-right max-lg:hidden">{value}</div>}
      {/* A row that opens a page says so with an arrow, like the reference's lists. Rows with buttons beside them skip it. */}
      {to && !action && phone === undefined && <CaretRight size={18} weight="bold" aria-hidden="true" className="shrink-0 text-[var(--text-faint)]" />}
    </div>
  )
  const pick = onSelect ? <button type="button" onClick={onSelect} aria-pressed={selected} className="block w-full rounded-md text-left">{body}</button> : null
  return (
    <ListRow swipe={swipe} className={`${selected ? 'ring-2 ring-[var(--accent)]' : ''}`}>
      {action || phone !== undefined ? (
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">{pick ?? (to ? <Link to={to} className="row-link block rounded-md">{body}</Link> : body)}</div>
          <div className="flex shrink-0 items-center gap-2">
            {action}
            {phone !== undefined && <ContactIcons phone={phone} name={typeof title === 'string' ? title : undefined} />}
          </div>
        </div>
      ) : to ? <Link to={to} className="row-link block rounded-md">{body}</Link> : body}
      {below && <div className="mt-2 flex flex-col gap-2">{below}</div>}
    </ListRow>
  )
}

/** The look of a row's one button (CompactRow `action`): a small pill that keeps its label on one line. */
export const rowActionBtn = btn('secondary', 'sm')
/** The filled version (Approve, Retry): the one main action in the row. */
export const rowActionPrimary = btn('primary', 'sm')

/** A small tag next to a row's name ("Inside", "Auto-closed", "Rejected"). One style everywhere (see styles.ts).
 *  One colour per state, the same on every screen: green = active / in / paid, yellow = expiring soon / waiting,
 *  red = expired / blocked / failed, blue = frozen / scheduled, grey = anything else. `warn` is the yellow one. */
export type { Tone }
export function RowTag({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return <span className={tagCls(tone)}>{children}</span>
}

/** Summary of a list as label/value pairs (big dot numbers): 2 columns on phones, one row on wide screens. Replaces run-on sentences. */
// Report strips (Dues, Reports): the bright tile set, one colour per tile, ink on top.
const DUSK_TONE = [
  'bg-[var(--ref-orange)] text-[var(--occ-fg)] [--money-text:var(--occ-fg)]',
  'bg-[var(--ref-lilac)] text-[var(--occ-fg)] [--money-text:var(--occ-fg)]',
  'bg-[var(--ref-pink)] text-[var(--occ-fg)] [--money-text:var(--occ-fg)]',
  'bg-[var(--ref-yellow)] text-[var(--occ-fg)] [--money-text:var(--occ-fg)]',
  'bg-[var(--ref-blue)] text-[var(--occ-fg)] [--money-text:var(--occ-fg)]',
  'bg-[var(--ref-brown)] text-[var(--occ-fg)] [--money-text:var(--occ-fg)]',
]
const STRIP_TONE = DUSK_TONE

export function StatStrip({ items: raw, loading = false, uniform = true, dusk = false }: { dusk?: boolean; items: { label: string; value: ReactNode; loading?: boolean; trend?: number | null; /** Money still owed: danger text on a plain card. */ owed?: boolean }[]; loading?: boolean; uniform?: boolean }) {
  // Summaries round durations to whole hours ("2 hr 43 min" -> "3 hr"), so they fit at full size next to counts.
  const items = raw.map((it) => ({ ...it, value: roundHours(it.value) }))
  const narrow = items.flatMap((it, i) => (dotEm(it.value) > 3 ? [] : [i]))
  const lastOddNarrow = narrow.length % 2 ? narrow[narrow.length - 1] : -1
  // uniform: every figure at the size of the one that needs the smallest, so the strip reads as one row of numbers.
  // Sized against the strip's width (the strip is the container): a tile's text width is its share of the row minus
  // padding (p-4 on phones, p-4 on PC), and each value must fit its own tile.
  const wide = (i: number) => dotEm(items[i].value) > 3 || i === lastOddNarrow
  const cols = Math.min(items.length, 4)
  const em = (i: number) => (dotEm(items[i].value) / 0.98).toFixed(3)
  const fitSm = `min(var(--strip-cap), ${items.map((_, i) => `calc((${wide(i) ? '100cqi - 2rem' : '(100cqi - var(--tile-gap)) / 2 - 2rem'}) / ${em(i)})`).join(', ')})`
  const fitLg = `min(var(--strip-cap), ${items.map((_, i) => `calc(((100cqi - ${cols - 1} * var(--tile-gap)) / ${cols} - 2.5rem) / ${em(i)})`).join(', ')})`
  const sizeOf = (i: number) => (uniform ? {} : { fontSize: fitSize(items[i].value) })
  return (
    // Summary strips, one tile per number, colours cycling through the palette.
    // A bento grid, not a wrapping row: every tile the same width and height (2 across on phones, up to 4 on PC),
    // so an odd tile out keeps its size instead of stretching across the row.
    <dl style={uniform ? ({ '--fit-sm': fitSm, '--fit-lg': fitLg, '--strip-cols': cols } as CSSProperties) : ({ '--strip-cols': cols } as CSSProperties)} className={`${uniform ? '@container' : ''} mb-4 grid grid-flow-dense grid-cols-2 gap-[var(--tile-gap)] [--strip-cap:3.5rem] lg:[--strip-cap:4.5rem] md:grid-cols-[repeat(var(--strip-cols),minmax(0,1fr))]`}>
      {items.map((it, i) => (
        // A wide value (an amount like "₹12,500") gets a double-width tile on phones, so it stays the size of the counts.
        // An odd narrow tile left over takes the whole row too, so no row has a hole.
        // Loading (the whole strip or one tile): the Overview's tile skeleton, the tile in its colour with one sweep, never a dash.
        <div key={it.label} aria-busy={loading || it.loading || undefined} className={`${loading || it.loading ? TILE_LOADING : ''} strip-tile ${uniform ? '' : '@container'} flex h-32 min-w-0 flex-col rounded-[var(--radius-lg)] p-4 lg:h-40 lg:p-4 ${dotEm(it.value) > 3 || i === lastOddNarrow ? 'col-span-2 md:col-span-1' : ''} ${it.owed ? 'bg-[var(--surface-2)]' : isMoney(it.value) ? 'bg-money-tile text-money-fg [--money-text:var(--money-fg)]' : (dusk ? DUSK_TONE : STRIP_TONE)[i % 6]}`}>
          <dt className={`${TILE_LABEL} justify-between gap-2`}>
            <span className="min-w-0 truncate">{it.label}</span>
            {it.trend != null && <Trend direction={it.trend > 0 ? 'up' : it.trend < 0 ? 'down' : 'level'} value={`${Math.abs(it.trend)}%`} label={`${it.trend > 0 ? 'Up' : it.trend < 0 ? 'Down' : 'Level'} ${Math.abs(it.trend)}% on the period before`} />}
          </dt>
          {/* Big dot-font numbers (the app's signature). Each value is sized to fit its own box (container query),
              so "14" stays big and "1 hr 15 min" shrinks instead of overflowing; durations get small unit words. */}
          {/* Each value fits its own tile under one shared cap, so counts match each other and a long amount
              ("₹12,500") shrinks alone instead of shrinking the whole strip. marginTop inline: .dot-num's own
              margins are unlayered CSS and would beat a utility class. */}
          <dd className={`dot-num whitespace-nowrap ${it.owed ? 'text-destructive' : ''} ${uniform ? '[font-size:var(--fit-sm)] md:[font-size:var(--fit-lg)]' : ''}`} style={{ ...sizeOf(i), marginTop: 'auto' }}>
            {typeof it.value === 'string' ? <DotText value={it.value} /> : it.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Width of a value in em at the dot font (digits 0.62em, unit words 0.34em a letter), turned into a size that fits
 *  the box: at most 2rem (2.5rem on wide boxes), smaller only when the value is long. */
function dotEm(v: ReactNode) {
  const t = typeof v === 'number' ? String(v) : typeof v === 'string' ? v : '00'
  // Dot font: a digit is 0.62em wide; unit words are set at 0.55em (0.33em a letter) with ~0.41em of margin each.
  const digits = t.replace(/[^0-9.,:·–\-/]/g, '').length + (t.includes('₹') ? 0.8 : 0)
  const letters = t.replace(/[^a-zA-Z]/g, '').length
  const units = (t.match(/[a-zA-Z]+/g) ?? []).length
  return digits * 0.62 + letters * 0.33 + units * 0.41 + 0.05
}
export function fitSize(v: ReactNode) {
  // Up to the strip cap (3.5rem on phones, 4.5rem on PC: what fits under the label in a 128/160px tile); long values shrink to fit.
  return `min(var(--strip-cap), ${Math.floor(98 / dotEm(v))}cqi)`
}

/** "2 hr 43 min" -> "3 hr", "1 hr" stays, "45 min" stays. Anything that is not a duration passes through. */
function roundHours(v: ReactNode): ReactNode {
  if (typeof v !== 'string') return v
  const m = /^(\d+) hr(?: (\d+) min)?$/.exec(v.trim())
  return m ? `${Math.max(1, Math.round(Number(m[1]) + Number(m[2] ?? 0) / 60))} hr` : v
}
