import { CalendarBlank, CaretLeft, CaretRight } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { createPortal } from 'react-dom'

// The app's date field: a field-styled button that opens the calendar of the OpenDesigner date-range-picker
// (src/styles/odl.css, .odl-date-range-picker), in place of the browser's own date pop-up. It takes the props of an
// <input type="date">: value/onChange (controlled) or react-hook-form's register (name, onChange, onBlur, ref), plus
// min and max. Values are 'YYYY-MM-DD'. Arrow keys move a day or a week, Page Up/Down a month, Enter picks, Escape closes.

type Change = { target: { value: string; name?: string } }
type Props = {
  value?: string
  defaultValue?: string
  onChange?: { bivarianceHack(e: Change): unknown }['bivarianceHack']
  onBlur?: () => void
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
}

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

export function DateInput({ value, defaultValue, onChange, onBlur, name, id, min, max, disabled, className = '', ref, autoFocus, ...aria }: Props) {
  const controlled = value !== undefined
  const [own, setOwn] = useState(defaultValue ?? '')
  const current = controlled ? value : own
  const [open, setOpen] = useState(false)
  const [focus, setFocus] = useState(current || todayIso())
  const [box, setBox] = useState<{ left: number; top: number; above: boolean; width: number }>({ left: 0, top: 0, above: false, width: 320 })
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const today = todayIso()
  const out = (d: string) => (!!min && d < min) || (!!max && d > max)

  const show = () => {
    const r = trigger.current!.getBoundingClientRect()
    const width = Math.min(352, window.innerWidth - 16)
    const above = window.innerHeight - r.bottom < 420 && r.top > window.innerHeight - r.bottom
    setBox({ left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), top: above ? r.top - 6 : r.bottom + 6, above, width })
    setFocus(current || (max && today > max ? max : min && today < min ? min : today))
    setOpen(true)
  }
  const pick = (d: string) => {
    if (out(d)) return
    if (!controlled) setOwn(d)
    onChange?.({ target: { value: d, name } })
    setOpen(false)
    onBlur?.()
    trigger.current?.focus()
  }

  // Close on a tap outside or on scroll of the page behind (the panel is placed once, from the button).
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !trigger.current?.contains(e.target as Node)) setOpen(false)
    }
    const away = (e: Event) => { if (!panel.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', down)
    window.addEventListener('scroll', away, true)
    window.addEventListener('resize', away)
    return () => {
      document.removeEventListener('pointerdown', down)
      window.removeEventListener('scroll', away, true)
      window.removeEventListener('resize', away)
    }
  }, [open])
  useLayoutEffect(() => {
    if (open) panel.current?.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus()
  }, [open, focus])

  const onKey = (e: KeyboardEvent) => {
    const step: Record<string, () => string> = {
      ArrowLeft: () => shift(focus, -1), ArrowRight: () => shift(focus, 1), ArrowUp: () => shift(focus, -7), ArrowDown: () => shift(focus, 7),
      PageUp: () => addMonths(focus, -1), PageDown: () => addMonths(focus, 1),
    }
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); trigger.current?.focus() }
    else if (step[e.key]) { e.preventDefault(); setFocus(step[e.key]()) }
  }

  const [fy, fm] = parts(focus)
  const lead = (new Date(Date.UTC(fy, fm - 1, 1)).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(fy, fm, 0)).getUTCDate()
  const monthName = new Date(Date.UTC(fy, fm - 1, 1)).toLocaleDateString('en-IN', { month: 'long', timeZone: 'UTC' })
  const minY = min ? parts(min)[0] : 1930
  const maxY = max ? parts(max)[0] : parts(today)[0] + 5
  const years = Array.from({ length: maxY - minY + 1 }, (_, i) => maxY - i)
  const prevOff = !!min && iso(fy, fm - 1, 1) <= min
  const nextOff = !!max && iso(fy, fm - 1, days) >= max

  return (
    <>
      <input ref={ref} type="hidden" name={name} value={current} readOnly />
      <button
        ref={trigger}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={aria['aria-label'] ? `${aria['aria-label']}${current ? `, ${label(current)}` : ''}` : undefined}
        aria-invalid={aria['aria-invalid']}
        aria-describedby={aria['aria-describedby']}
        disabled={disabled}
        autoFocus={autoFocus}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); show() } }}
        className={`flex items-center justify-between gap-2 text-left tabular-nums disabled:opacity-50 ${className} ${current ? 'text-foreground' : 'text-[var(--text-faint)]'}`}
      >
        <span className="min-w-0 flex-1 truncate">{current ? label(current) : 'Choose a date'}</span>
        <CalendarBlank size={18} aria-hidden="true" className="shrink-0 text-muted-foreground" />
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            role="dialog"
            aria-label={aria['aria-label'] ? `Choose ${aria['aria-label'].toLowerCase()}` : 'Choose a date'}
            className="odl-date-range-picker odl-date-picker menu-in fixed z-[80]"
            style={{ left: box.left, width: box.width, ...(box.above ? { bottom: window.innerHeight - box.top } : { top: box.top }) }}
            onKeyDown={onKey}
          >
            <div className="odl-main">
              <div className="odl-month">
                <div className="odl-mhead">
                  <button type="button" className="odl-nav is-prev" aria-label="Previous month" disabled={prevOff} onClick={() => setFocus(addMonths(focus, -1))}>
                    <CaretLeft aria-hidden="true" />
                  </button>
                  <h3>
                    {monthName}{' '}
                    <select aria-label="Year" className="odl-year" value={fy} onChange={(e) => setFocus(addMonths(focus, (Number(e.target.value) - fy) * 12))}>
                      {years.map((y) => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </h3>
                  <button type="button" className="odl-nav is-next" aria-label="Next month" disabled={nextOff} onClick={() => setFocus(addMonths(focus, 1))}>
                    <CaretRight aria-hidden="true" />
                  </button>
                </div>
                <div className="odl-wd" aria-hidden="true">
                  {WD.map((w) => <abbr key={w} title={w}>{w.slice(0, 1)}</abbr>)}
                </div>
                <div className="odl-grid" role="grid" aria-label={`${monthName} ${fy}`}>
                  {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
                  {Array.from({ length: days }, (_, i) => {
                    const d = iso(fy, fm - 1, i + 1)
                    const on = d === current
                    return (
                      <button
                        key={d}
                        type="button"
                        role="gridcell"
                        data-date={d}
                        tabIndex={d === focus ? 0 : -1}
                        aria-selected={on}
                        aria-current={d === today ? 'date' : undefined}
                        aria-label={label(d)}
                        disabled={out(d)}
                        onClick={() => pick(d)}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(d) } }}
                        className={`odl-day ${on ? 'is-start is-end' : ''} ${d === today ? 'is-today' : ''}`}
                      >
                        <span>{i + 1}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
            <footer>
              <p className="odl-summary">{current ? <>Chosen <strong>{label(current)}</strong></> : 'No date chosen'}</p>
              <div className="odl-actions">
                <button type="button" className="odl-cancel" onClick={() => { setOpen(false); trigger.current?.focus() }}>Cancel</button>
                {!out(today) && <button type="button" className="odl-apply" onClick={() => pick(today)}>Today</button>}
              </div>
            </footer>
          </div>,
          document.body,
        )}
    </>
  )
}
