import { Block } from './Skeleton'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/** The big number of a tile. Every tile uses the same cap size (72px, 96px on large screens); a long value is measured against
 *  its tile and shrinks to fit. The zone has a fixed height and the number sits on its bottom edge. A tile reads top to bottom as:
 *  label, space, Figure, Foot (fixed height), so every tile in a row shares one baseline whatever its footer says.
 *  `fit`: pass the longest value of the row to every tile so they all get the same size. */
/** A duration like "1 hr 05 min" in the dot font: digits big, unit words small in body type (see .dot-num .unit). */
export function DotUnits({ text }: { text: string }) {
  return <>{text.split(/(\d+)/).filter((part) => part.trim() !== '').map((part, i) => (/\d/.test(part) ? part : <span key={i} className="unit">{part.trim()}</span>))}</>
}

/** `hero`: the one number a screen is about (a member's days left). Up to 160px instead of the tile cap of 96px. */
/** `reserve`: px kept free for a wide suffix ("days left"), so the number never pushes it off the tile. */
export function Figure({ value, suffix, fit, loading, hero, reserve }: { value: string; suffix?: ReactNode; fit?: string; loading?: boolean; hero?: boolean; reserve?: number }) {
  const zone = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLParagraphElement>(null)
  const previous = useRef(value)
  const [size, setSize] = useState(60)
  // A changed value fades and rises into place, so a live update is noticed. Skipped for reduced motion.
  useEffect(() => {
    if (previous.current === value) return
    previous.current = value
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    text.current?.animate(
      [{ opacity: 0.35, transform: 'translateY(0.12em)' }, { opacity: 1, transform: 'none' }],
      { duration: 350, easing: 'ease-out' },
    )
  }, [value])
  useLayoutEffect(() => {
    const el = zone.current
    if (!el) return
    const measure = () => {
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
        const room = (el.clientWidth - (reserve ?? (suffix ? (hero ? 120 : 40) : 0))) / (Math.max(value.length, fit?.length ?? 0) * 0.62 + 0.2)
        setSize(Math.max(64, Math.min(cap, Math.floor(room))))
        return
      }
      // Money: shrinks to fit its tile, never below 40px.
      const cap = window.innerWidth >= 1024 ? 96 : 72
      const chars = Math.max(value.length, fit?.length ?? 0)
      const room = el.clientWidth / (chars * 0.72 + (suffix ? 0.9 : 0.2))
      setSize(Math.max(40, Math.min(cap, Math.floor(room))))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [value, suffix, fit, hero, reserve])
  return (
    <div ref={zone} className={`mt-auto flex items-end pt-4 ${hero ? 'min-h-[5.5rem]' : 'h-[5.5rem] lg:h-[7rem]'}`}>
      {loading ? <Block className="h-12 w-24 rounded-[var(--radius-md)] lg:h-16 lg:w-32" /> : (
      <p ref={text} className="dot-num whitespace-nowrap" style={{ fontSize: `${size / 16}rem` }}>
        {value === '–' ? <span className="missing">–</span> : value.startsWith('₹') ? <><span className="rupee">₹</span>{value.slice(1)}</> : /[a-z]/.test(value) ? <DotUnits text={value} /> : value}
        {suffix}
      </p>
      )}
    </div>
  )
}
