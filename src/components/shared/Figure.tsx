import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/** The big number of a tile. Every tile uses the same cap size (72px); a long value is measured against
 *  its tile and shrinks to fit. The zone has a fixed height and the number sits on its bottom edge. A tile reads top to bottom as:
 *  label, space, Figure, Foot (fixed height), so every tile in a row shares one baseline whatever its footer says.
 *  `fit`: pass the longest value of the row to every tile so they all get the same size. */
export function Figure({ value, suffix, fit }: { value: string; suffix?: ReactNode; fit?: string }) {
  const zone = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(60)
  useLayoutEffect(() => {
    const el = zone.current
    if (!el) return
    const measure = () => {
      const cap = 72
      const chars = Math.max(value.length, fit?.length ?? 0)
      const room = el.clientWidth / (chars * 0.62 + (suffix ? 0.9 : 0.2))
      setSize(Math.max(24, Math.min(cap, Math.floor(room))))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [value, suffix, fit])
  return (
    <div ref={zone} className="mt-auto flex h-[4.5rem] items-end pt-4">
      <p className="font-dot leading-none tabular-nums" style={{ fontSize: `${size / 16}rem` }}>
        {value}
        {suffix}
      </p>
    </div>
  )
}
