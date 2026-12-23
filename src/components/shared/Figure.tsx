import { NoValue } from './NoValue'
import { Block } from './Skeleton'
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

/** The big number of a tile. Every tile uses the same cap size (72px, 96px on large screens); a long value is measured against
 *  its tile and shrinks to fit. The zone has a fixed height and the number sits on its bottom edge. A tile reads top to bottom as:
 *  label, space, Figure, Foot (fixed height), so every tile in a row shares one baseline whatever its footer says.
 *  `fit`: pass the longest value of the row to every tile so they all get the same size. */
/** A duration like "1 hr 05 min" in the dot font: digits big, unit words small in body type (see .dot-num .unit). */
export function DotUnits({ text }: { text: string }) {
  return <>{text.split(/(\d+)/).filter((part) => part.trim() !== '').map((part, i) => (/\d/.test(part) ? part : <span key={i} className="unit">{part.trim()}</span>))}</>
}

/** A number that rolls only the digits that changed, compared from the right (ones with ones). The first one shown stands still. */
export function Digits({ text }: { text: string }) {
  const [was, setWas] = useState({ text, from: null as string | null })
  if (was.text !== text) setWas({ text, from: was.text })
  if (was.from === null) return <>{text}</>
  const amount = (s: string) => Number(s.replace(/[^\d.]/g, '')) || 0
  const roll = { '--roll': amount(text) >= amount(was.from) ? 1 : -1 } as CSSProperties
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {[...text].map((c, i) => {
          const place = text.length - i
          const same = was.from![was.from!.length - place] === c
          return <span key={`${place}${c}`} className={same ? 'inline-block' : 'digit-in'} style={same ? undefined : roll}>{c}</span>
        })}
      </span>
    </>
  )
}

/** A value inside dot type, one treatment everywhere: the rupee sign (also after a minus) and % in the body font,
 *  duration units small, a missing value as three dots. */
export function DotText({ value }: { value: string }) {
  if (value === '–') return <NoValue className="missing" />
  const r = value.indexOf('₹')
  if (r >= 0) return <>{value.slice(0, r)}<span className="rupee">₹</span><Digits text={value.slice(r + 1)} /></>
  if (/\d/.test(value) && /[a-z]/.test(value)) return <DotUnits text={value} />
  if (value.endsWith('%')) return <>{value.slice(0, -1)}<span className="pct">%</span></>
  return <Digits text={value} />
}

/** `hero`: the one number a screen is about (a member's days left). Up to 160px instead of the tile cap of 96px. */
/** `reserve`: px kept free for a wide suffix ("days left"), so the number never pushes it off the tile. */
/** `unit`: the word or fraction after a number ("days left", "pm", "/ 30"), one style everywhere: dot font at 0.4 of the
 *  number, counted into the width so the pair always fits. */
/** `unitBelow`: on phones the unit goes under the number, so a half-width tile gives the digits its full width. */
/** `fitEm`: the width (number + unit, in em) of the widest value in a row of tiles, so neighbours get one size. */
/** `top`: the number zone sits right under the label instead of sinking to the footer, so tiles with different
 *  footers (buttons vs. text) still put their numbers on one line. */
export function Figure({ value, suffix, unit, unitBelow, fit, fitEm, loading, hero, reserve, top }: { value: string; suffix?: ReactNode; unit?: string; unitBelow?: boolean; fit?: string; fitEm?: number; loading?: boolean; hero?: boolean; reserve?: number; top?: boolean }) {
  const zone = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(60)
  useLayoutEffect(() => {
    const el = zone.current
    if (!el) return
    const measure = () => {
      // Inside a tile grid that is mid-reflow (lib/hover-grid.ts): keep the size; re-fit once it settles.
      if (el.closest('[data-reflowing]')) return
      if (/[a-z]/.test(value)) {
        // A duration ("1 hr 05 min"): digits at 0.62em each, unit words (dot font at 0.4em) at 0.25em a letter plus their gaps.
        const digits = value.replace(/[^\d]/g, '').length
        const letters = value.replace(/[^a-z]/g, '').length
        const words = value.split(/\d+/).filter((w) => w.trim()).length
        const room = el.clientWidth / (digits * 0.62 + letters * 0.34 + words * 0.5 + 0.2)
        setSize(Math.max(32, Math.min(96, Math.floor(room))))
        return
      }
      if (/^[\d–:.-]+$/.test(value)) {
        // A count: sized on its own digits (never on the row or the suffix), clamp(4rem, 18vw, 6rem), at least 64px.
        const cap = hero ? 160 : Math.min(96, Math.max(64, window.innerWidth * 0.18))
        // Real dot-font widths: a digit is 0.62em, the colon and point are 0.3em. `fit` sizes several tiles alike
        // (a row holding a count and a clock time uses the time's width for both, so they match).
        const ems = (t: string) => [...t].reduce((w, c) => w + (c === ':' || c === '.' ? 0.3 : 0.62), 0.05)
        // A unit is 0.4em per size step: 0.12em gap plus 0.25em a character (in a fitted row, assume at least 4 characters).
        const unitEms = unit && !(unitBelow && window.innerWidth < 1024) ? 0.12 + unit.length * 0.25 : 0
        const room = (el.clientWidth - (reserve ?? (suffix ? (hero ? 120 : 32) : 0))) / Math.max(ems(value) + unitEms, fit ? ems(fit) + unitEms : 0, fitEm ?? 0)
        // Counts never go below 64px on their own; a clock time, or a count sized with a row (`fit`), may go to 40px.
        setSize(Math.max(value.includes(':') || fit || fitEm ? 32 : 64, Math.min(cap, Math.floor(room))))
        return
      }
      // Money: shrinks to fit its tile, never below 24px (a 360px phone has half-width tiles of about 130px inside).
      const cap = window.innerWidth >= 1024 ? 96 : 72
      const chars = Math.max(value.length, fit?.length ?? 0)
      const room = (el.clientWidth - (reserve ?? 0)) / (chars * 0.72 + (suffix ? 0.9 : 0.2))
      setSize(Math.max(24, Math.min(cap, Math.floor(room))))
    }
    measure()
    const grid = el.closest('.tile-grid')
    // While the grid's columns tween the figure holds its size: re-fitting every frame re-renders and re-lays out the
    // tile 60 times a second (the hover lag). It re-fits once when the grid settles (tilegrid:settled below).
    const ro = new ResizeObserver(() => { if (!grid?.hasAttribute('data-reflowing')) measure() })
    ro.observe(el)
    grid?.addEventListener('tilegrid:settled', measure)
    return () => { ro.disconnect(); grid?.removeEventListener('tilegrid:settled', measure) }
  }, [value, suffix, unit, unitBelow, fit, fitEm, hero, reserve])
  return (
    <div ref={zone} data-fig className={`${top ? '' : 'mt-auto'} flex items-end pt-4 ${hero ? 'min-h-[5.5rem]' : 'h-[5.5rem] lg:h-[7rem]'}`}>
      {loading ? <Block className="h-12 w-24 rounded-[var(--radius-md)] lg:h-16 lg:w-32" /> : (
      <p className={`dot-num whitespace-nowrap ${size < 30 ? 'num-plain' : ''}`} style={{ fontSize: `${size / 16}rem` }}>
        <DotText value={value} />
        {unit && <span className={`fig-unit ${unitBelow ? 'max-lg:mt-2 max-lg:ml-0 max-lg:block' : ''}`}>{unit}</span>}
        {suffix}
      </p>
      )}
    </div>
  )
}

