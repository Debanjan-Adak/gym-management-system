import { CalendarBlank, CaretLeft, CaretRight } from '@phosphor-icons/react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useBackLayer } from '@/lib/backStack'
import { swallowClick } from './menuKeys'

// The app's date fields: a field-styled button that opens the calendar of the OpenDesigner date-range-picker
// (src/styles/odl.css, .odl-date-range-picker), in place of the browser's own date pop-up. Values are 'YYYY-MM-DD'.
// DateInput picks one date and takes the props of an <input type="date"> (value/onChange, or react-hook-form's register).
// DateRangeInput picks From and To in one calendar: the first tap is the start, the second the end.
// Arrow keys move a day or a week, Page Up/Down a month, Enter picks, Escape closes.

const WD = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`
const parts = (s: string) => s.split('-').map(Number) as [number, number, number]
/** Today in India, as 'YYYY-MM-DD'. */
const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const shift = (s: string, days: number) => {
  const [y, m, d] = parts(s)
  const t = new Date(Date.UTC(y, m - 1, d + days))
  return iso(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate())
}
const addMonths = (s: string, n: number) => {
  const [y, m, d] = parts(s)
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate()
  const t = new Date(Date.UTC(y, m - 1 + n, Math.min(d, last)))
  return iso(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate())
}
const label = (s: string) =>
  new Date(`${s}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const short = (s: string) => new Date(`${s}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) + 1
/** "1–14 Dec 2026", "28 Nov – 4 Dec 2026", "28 Dec 2026 – 3 Jan 2027". */
export const rangeLabel = (from: string, to: string) => {
  if (from === to) return label(from)
  if (from.slice(0, 7) === to.slice(0, 7)) return `${parts(from)[2]}–${label(to)}`
  if (from.slice(0, 4) === to.slice(0, 4)) return `${short(from)} – ${label(to)}`
  return `${label(from)} – ${label(to)}`
}

/** Opening, placing (under the button, or above when there is no room) and closing the pop-up. */
function usePopover(trigger: RefObject<HTMLButtonElement | null>, panel: RefObject<HTMLDivElement | null>) {
  const [open, setOpen] = useState(false)
  const [box, setBox] = useState({ left: 0, top: 0, width: 352 })
  // Under the button, else above it, else as low as still shows all of it: the panel is never cut off by the screen.
  const place = useCallback(() => {
    if (!trigger.current) return
    const r = trigger.current.getBoundingClientRect()
    const width = Math.min(352, window.innerWidth - 16)
    const height = Math.min(panel.current?.offsetHeight || 470, window.innerHeight - 16)
    let top = r.bottom + 6
    if (top + height > window.innerHeight - 8) top = r.top - 6 - height >= 8 ? r.top - 6 - height : window.innerHeight - 8 - height
    setBox({ left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), top: Math.max(8, top), width })
  }, [panel, trigger])
  const show = () => { place(); setOpen(true) }
  useBackLayer(open, () => setOpen(false))
  // Placed again once it is on screen and its real height is known.
  useLayoutEffect(() => { if (open) place() }, [open, place])
  const close = (refocus = true) => { setOpen(false); if (refocus) trigger.current?.focus() }
  // Close on a tap outside; follow the button when the page scrolls or resizes.
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => {
      if (panel.current?.contains(e.target as Node) || trigger.current?.contains(e.target as Node)) return
      swallowClick(e)
      setOpen(false)
    }
    document.addEventListener('pointerdown', down)
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      document.removeEventListener('pointerdown', down)
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open, panel, trigger, place])
  const style = { left: box.left, top: box.top, width: box.width, maxHeight: window.innerHeight - 16, overflowY: 'auto' as const }
  return { open, show, close, style }
}

/** One month of the date-range-picker: header with year select, weekday row, day grid. `classOf` marks the
 *  chosen days (is-start, is-end, is-range, has-start, has-end) and any page-specific state (is-closed...).
 *  Needs an .odl-date-range-picker ancestor for its styles. */
export function CalendarMonth({ focus, setFocus, min, max, classOf, onPick, onHover, describe }: {
  focus: string; setFocus: (d: string) => void; min?: string; max?: string
  classOf: (d: string) => string; onPick: (d: string) => void; onHover?: (d: string | null) => void
  /** Extra words for a day's spoken name, e.g. "closed". */
  describe?: (d: string) => string | undefined
}) {
  const today = todayIso()
  const [fy, fm] = parts(focus)
  const lead = (new Date(Date.UTC(fy, fm - 1, 1)).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(fy, fm, 0)).getUTCDate()
  const monthName = new Date(Date.UTC(fy, fm - 1, 1)).toLocaleDateString('en-IN', { month: 'long', timeZone: 'UTC' })
  const minY = min ? parts(min)[0] : 1930
  const maxY = Math.max(fy, max ? parts(max)[0] : parts(today)[0] + 5)
  const years = Array.from({ length: maxY - Math.min(minY, fy) + 1 }, (_, i) => maxY - i)
  const out = (d: string) => (!!min && d < min) || (!!max && d > max)
  return (
    <div className="odl-month">
      <div className="odl-mhead">
        <button type="button" className="odl-nav is-prev" aria-label="Previous month" disabled={!!min && iso(fy, fm - 1, 1) <= min} onClick={() => setFocus(addMonths(focus, -1))}>
          <CaretLeft aria-hidden="true" />
        </button>
        <h3>
          {monthName}{' '}
          <select aria-label="Year" className="odl-year" value={fy} onChange={(e) => setFocus(addMonths(focus, (Number(e.target.value) - fy) * 12))}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </h3>
        <button type="button" className="odl-nav is-next" aria-label="Next month" disabled={!!max && iso(fy, fm - 1, days) >= max} onClick={() => setFocus(addMonths(focus, 1))}>
          <CaretRight aria-hidden="true" />
        </button>
      </div>
      <div className="odl-wd" aria-hidden="true">
        {WD.map((w) => <abbr key={w} title={w}>{w.slice(0, 1)}</abbr>)}
      </div>
      <div className="odl-grid" role="grid" aria-label={`${monthName} ${fy}`} onMouseLeave={() => onHover?.(null)}>
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const d = iso(fy, fm - 1, i + 1)
          const cls = classOf(d)
          return (
            <button
              key={d}
              type="button"
              role="gridcell"
              data-date={d}
              tabIndex={d === focus ? 0 : -1}
              aria-selected={/is-(start|end)/.test(cls)}
              aria-current={d === today ? 'date' : undefined}
              aria-label={[label(d), describe?.(d)].filter(Boolean).join(', ')}
              disabled={out(d)}
              onClick={() => onPick(d)}
              onMouseEnter={() => onHover?.(d)}
              onFocus={() => onHover?.(d)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(d) } }}
              className={`odl-day ${cls} ${d === today ? 'is-today' : ''}`}
            >
              <span>{i + 1}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function calendarKeys(focus: string, setFocus: (d: string) => void, close: () => void) {
  return (e: KeyboardEvent) => {
    const step: Record<string, () => string> = {
      ArrowLeft: () => shift(focus, -1), ArrowRight: () => shift(focus, 1), ArrowUp: () => shift(focus, -7), ArrowDown: () => shift(focus, 7),
      PageUp: () => addMonths(focus, -1), PageDown: () => addMonths(focus, 1),
    }
    if (e.key === 'Escape') { e.preventDefault(); close() }
    else if (step[e.key]) { e.preventDefault(); setFocus(step[e.key]()) }
  }
}

function Trigger({ trigger, open, text, empty, onToggle, className, icon, ...rest }: {
  trigger: RefObject<HTMLButtonElement | null>; open: boolean; text: ReactNode; empty: boolean; onToggle: () => void; className: string; icon?: ReactNode
  id?: string; disabled?: boolean; autoFocus?: boolean; 'aria-label'?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string
}) {
  return (
    <button
      ref={trigger}
      type="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={onToggle}
      onKeyDown={(e) => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); onToggle() } }}
      className={`flex items-center justify-between gap-2 text-left tabular-nums disabled:opacity-50 ${className} ${empty ? 'text-[var(--text-faint)]' : 'text-foreground'}`}
      {...rest}
    >
      <span className="min-w-0 flex-1 truncate">{text}</span>
      {icon ?? <CalendarBlank size={18} aria-hidden="true" className="shrink-0 text-muted-foreground" />}
    </button>
  )
}

type Change = { target: { value: string; name?: string } }
type Props = {
  value?: string
  defaultValue?: string
  onChange?: { bivarianceHack(e: Change): unknown }['bivarianceHack']
  onBlur?: { bivarianceHack(e: Change & { type: 'blur' }): unknown }['bivarianceHack']
  name?: string
  id?: string
  min?: string
  max?: string
  disabled?: boolean
  className?: string
  ref?: Ref<HTMLInputElement>
  'aria-label'?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
  autoFocus?: boolean
  /** Takes the place of the small calendar glyph, for a button that is only an icon. */
  icon?: ReactNode
}

export function DateInput({ value, defaultValue, onChange, onBlur, name, id, min, max, disabled, className = '', ref, autoFocus, icon, ...aria }: Props) {
  const controlled = value !== undefined
  const [own, setOwn] = useState(defaultValue ?? '')
  const current = controlled ? value : own
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const pop = usePopover(trigger, panel)
  const today = todayIso()
  const out = (d: string) => (!!min && d < min) || (!!max && d > max)
  const [focus, setFocus] = useState(current || today)
  useLayoutEffect(() => {
    if (pop.open) panel.current?.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus()
  }, [pop.open, focus])

  const toggle = () => {
    if (pop.open) return pop.close(false)
    setFocus(current || (max && today > max ? max : min && today < min ? min : today))
    pop.show()
  }
  const pick = (d: string) => {
    if (out(d)) return
    if (!controlled) setOwn(d)
    onChange?.({ target: { value: d, name } })
    onBlur?.({ target: { value: d, name }, type: 'blur' })
    pop.close()
  }

  return (
    <>
      <input ref={ref} type="hidden" name={name} value={current} readOnly />
      <Trigger
        trigger={trigger} open={pop.open} onToggle={toggle} className={className} icon={icon} id={id} disabled={disabled} autoFocus={autoFocus}
        text={current ? label(current) : 'Choose a date'} empty={!current}
        aria-label={aria['aria-label'] ? `${aria['aria-label']}${current ? `, ${label(current)}` : ''}` : undefined}
        aria-invalid={aria['aria-invalid']} aria-describedby={aria['aria-describedby']}
      />
      {pop.open &&
        createPortal(
          <div ref={panel} role="dialog" aria-label={aria['aria-label'] ? `Choose ${aria['aria-label'].toLowerCase()}` : 'Choose a date'}
            className="odl-date-range-picker odl-date-picker menu-in fixed z-[80]" style={pop.style} onKeyDown={calendarKeys(focus, setFocus, () => pop.close())}>
            <div className="odl-main">
              <CalendarMonth focus={focus} setFocus={setFocus} min={min} max={max} classOf={(d) => (d === current ? 'is-start is-end' : '')} onPick={pick} />
            </div>
            <footer>
              <p className="odl-summary">{current ? <>Chosen <strong>{label(current)}</strong></> : 'No date chosen'}</p>
              <div className="odl-actions">
                <button type="button" className="odl-cancel" onClick={() => pop.close()}>Cancel</button>
                {!out(today) && <button type="button" className="odl-apply" onClick={() => pick(today)}>Today</button>}
              </div>
            </footer>
          </div>,
          document.body,
        )}
    </>
  )
}

const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, i, 1)).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }))

/** Picks a month: a year with an arrow on each side, then its twelve months. One tap chooses. Values are 'YYYY-MM-01'. */
export function MonthInput({ value, min, max, display, onPick, className = '' }: { value: string; min?: string; max?: string; display: string; onPick: (month: string) => void; className?: string }) {
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const pop = usePopover(trigger, panel)
  const [focus, setFocus] = useState(value)
  const [year, month] = parts(focus)
  const out = (m: string) => (!!min && m.slice(0, 7) < min.slice(0, 7)) || (!!max && m.slice(0, 7) > max.slice(0, 7))
  // Moving a year or a month past the limits stops at the limit.
  const go = (m: string) => setFocus(!!max && m.slice(0, 7) > max.slice(0, 7) ? `${max.slice(0, 7)}-01` : !!min && m.slice(0, 7) < min.slice(0, 7) ? `${min.slice(0, 7)}-01` : m)
  useLayoutEffect(() => {
    if (pop.open) panel.current?.querySelector<HTMLButtonElement>(`[data-month="${focus}"]`)?.focus()
  }, [pop.open, focus])
  const toggle = () => {
    if (pop.open) return pop.close(false)
    setFocus(`${value.slice(0, 7)}-01`)
    pop.show()
  }
  const keys = (e: KeyboardEvent) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3, PageUp: -12, PageDown: 12 }
    if (e.key === 'Escape') { e.preventDefault(); pop.close() }
    else if (step[e.key]) { e.preventDefault(); go(addMonths(focus, step[e.key])) }
  }
  const arrow = 'grid size-11 place-items-center rounded-full hover:bg-white/15 disabled:opacity-30'
  return (
    <>
      <Trigger trigger={trigger} open={pop.open} onToggle={toggle} className={className} text={display} empty={false} aria-label={`Choose a month, ${display}`} />
      {pop.open &&
        createPortal(
          <div ref={panel} role="dialog" aria-label="Choose a month" onKeyDown={keys}
            className="menu-in fixed z-[80] rounded-[var(--radius-lg)] border border-white/10 bg-black p-4 text-white shadow-[0_12px_32px_rgb(0_0_0/0.5)]" style={pop.style}>
            <div className="mb-2 flex items-center justify-between">
              <button type="button" aria-label="Previous year" disabled={out(iso(year - 1, 11, 1))} onClick={() => go(addMonths(focus, -12))} className={arrow}><CaretLeft size={20} weight="bold" aria-hidden="true" /></button>
              <p aria-live="polite" className="text-lg font-extrabold tabular-nums">{year}</p>
              <button type="button" aria-label="Next year" disabled={out(iso(year + 1, 0, 1))} onClick={() => go(addMonths(focus, 12))} className={arrow}><CaretRight size={20} weight="bold" aria-hidden="true" /></button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {MONTHS.map((name, i) => {
                const m = iso(year, i, 1)
                const on = m.slice(0, 7) === value.slice(0, 7)
                return (
                  <button key={m} type="button" data-month={m} tabIndex={i === month - 1 ? 0 : -1} aria-pressed={on} disabled={out(m)} aria-label={`${name} ${year}`}
                    onClick={() => { onPick(m); pop.close() }}
                    className={`min-h-12 rounded-full text-base font-bold disabled:opacity-30 ${on ? 'bg-accent text-black' : 'hover:bg-white/15'}`}>
                    {name}
                  </button>
                )
              })}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

/** From and To in one calendar. Turning to another month takes that whole month. A tap starts a range, a second tap ends it
 *  (tapping before the start starts again there); one tap alone is that one day. Nothing changes until Apply. */
export function DateRangeInput({ from, to, onChange, min, max, className = '', label: name = 'Dates', startOpen = false }: {
  from: string; to: string; onChange: (r: { from: string; to: string }) => void; min?: string; max?: string; className?: string; label?: string
  /** Opens the calendar as soon as it appears. */
  startOpen?: boolean
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const pop = usePopover(trigger, panel)
  const [start, setStart] = useState(from)
  const [end, setEnd] = useState<string | null>(to)
  const [hover, setHover] = useState<string | null>(null)
  const [focus, setFocus] = useState(to || todayIso())
  useLayoutEffect(() => {
    if (pop.open) panel.current?.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus()
  }, [pop.open, focus])

  const toggle = () => {
    if (pop.open) return pop.close(false)
    setStart(from); setEnd(to); setHover(null); setFocus(to || from || todayIso())
    pop.show()
  }
  useEffect(() => { if (startOpen) toggle() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // The arrows and the year: the month shown becomes the range, unless a range is half made and its end lies in another month.
  const turn = (d: string) => {
    setFocus(d)
    if (end === null) return
    const [y, m] = parts(d)
    const first = iso(y, m - 1, 1)
    const lastDay = iso(y, m - 1, new Date(Date.UTC(y, m, 0)).getUTCDate())
    setStart(min && first < min ? min : first)
    setEnd(max && lastDay > max ? max : lastDay)
  }
  const pick = (d: string) => {
    if (end !== null || d < start) { setStart(d); setEnd(null) } else setEnd(d)
  }
  // While choosing the end, the range follows the pointer or the focused day.
  const last = end ?? (hover && hover >= start ? hover : null)
  const classOf = (d: string) => {
    const c: string[] = []
    if (d === start) c.push('is-start', last && last !== start ? 'has-end' : '')
    if (last && d === last) c.push('is-end', last !== start ? 'has-start' : '')
    if (last && d > start && d < last) c.push('is-range')
    return c.join(' ')
  }
  const apply = () => { onChange({ from: start, to: end ?? start }); pop.close() }

  return (
    <>
      <Trigger trigger={trigger} open={pop.open} onToggle={toggle} className={className} text={rangeLabel(from, to)} empty={false}
        aria-label={`${name}, ${rangeLabel(from, to)}`} />
      {pop.open &&
        createPortal(
          <div ref={panel} role="dialog" aria-label={`Choose ${name.toLowerCase()}`}
            className="odl-date-range-picker odl-date-picker menu-in fixed z-[80]" style={pop.style} onKeyDown={calendarKeys(focus, setFocus, () => pop.close())}>
            <div className="odl-main">
              <div className="odl-fields" aria-live="polite">
                <label className={`odl-field ${end === null ? '' : 'is-active'}`}><span>From</span><output>{label(start)}</output></label>
                <span className="odl-arrow" aria-hidden="true"><CaretRight /></span>
                <label className={`odl-field ${end === null ? 'is-active' : ''}`}><span>To</span><output className={end ? '' : 'is-empty'}>{end ? label(end) : 'Same day'}</output></label>
              </div>
              <CalendarMonth focus={focus} setFocus={turn} min={min} max={max} classOf={classOf} onPick={pick} onHover={setHover} />
            </div>
            <footer>
              <p className="odl-summary">{end ? <><strong>{daysBetween(start, end)}</strong> {daysBetween(start, end) === 1 ? 'day' : 'days'}</> : 'One day, or tap a last day'}</p>
              <div className="odl-actions">
                <button type="button" className="odl-cancel" onClick={() => pop.close()}>Cancel</button>
                <button type="button" className="odl-apply" onClick={apply}>Apply</button>
              </div>
            </footer>
          </div>,
          document.body,
        )}
    </>
  )
}
