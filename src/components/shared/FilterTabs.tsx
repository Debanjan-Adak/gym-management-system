import { useLayoutEffect, useRef, useState } from 'react'
import { Select } from '@/components/shared/Select'
import { pickByKey, tabStop } from '@/lib/roving'
import { countBadge, segItem, segPill, segTrack } from './styles'

// Adaptive filter: up to 3 options (4 if all are one short word) stay a segmented pill control (it shrinks to fit, never scrolls). More than 3 become one
// dropdown showing the current choice and its count on screens under 1024px, and pills (wrapping) on wide screens.
export function FilterTabs<T extends string>({
  tabs, value, onChange, label,
}: { tabs: { id: T; label: string; /** How many there are. */ count?: number; /** Things in there that need someone to act. Hidden at 0. */ waiting?: number }[]; value: T; onChange: (id: T) => void; label: string }) {
  // Four names of one short word still fit side by side on a phone.
  const many = tabs.length > 4 || (tabs.length === 4 && tabs.some((t) => t.label.length > 7 || t.count !== undefined))
  const list = useRef<HTMLDivElement>(null)
  // One filled pill slides to the picked tab instead of the fill jumping between buttons. It is measured from the
  // picked button, so it follows wrapping rows and resizes; the first placement does not slide in from nowhere.
  const [pill, setPill] = useState<{ x: number; y: number; w: number; h: number; moved: boolean } | null>(null)
  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    const place = () => {
      const b = el.querySelector<HTMLElement>('[aria-selected="true"]')
      if (!b || !b.offsetWidth) return
      const next = { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight }
      setPill((p) => (p && p.x === next.x && p.y === next.y && p.w === next.w && p.h === next.h ? p : { ...next, moved: p != null }))
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(el)
    return () => ro.disconnect()
  }, [value, tabs.length])
  const stop = tabStop(tabs.map((t) => t.id), value)
  const pills = (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      onKeyDown={pickByKey}
      className={`${many ? 'hidden lg:flex' : 'flex'} relative isolate ${segTrack} ${many ? 'w-fit' : 'w-full sm:w-fit'}`}
    >
      {pill && (
        <span
          aria-hidden="true"
          className={`absolute left-0 top-0 -z-10 ${segPill} motion-reduce:transition-none [[role=tablist]:has(:focus-visible)>&]:!transition-none ${pill.moved ? 'transition-[transform,width,height] duration-[var(--dur-press)] ease-[var(--ease-in-out)]' : ''}`}
          style={{ width: pill.w, height: pill.h, transform: `translate(${pill.x}px, ${pill.y}px)` }}
        />
      )}
      {tabs.map((t) => {
        const on = t.id === value
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={t.id === stop ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={`${segItem(on)} ${tabs.length > 3 ? 'max-sm:gap-1 max-sm:px-1' : ''} sm:flex-none ${on && !pill ? 'bg-accent' : ''}`}
          >
            <span className="truncate">{t.label}</span>
            {/* Two digits wide from the start, so the 0 shown while loading and the real count take the same room. */}
            {t.count !== undefined && <span className="min-w-[2ch] text-center tabular-nums leading-none">{t.count}</span>}
            {!!t.waiting && <span className={`${countBadge} ${tabs.length > 3 ? 'max-sm:px-1' : ''} ${on ? '!bg-black !text-white' : ''}`}>{t.waiting}<span className="sr-only"> waiting</span></span>}
          </button>
        )
      })}
    </div>
  )
  if (!many) return pills
  return (
    <>
      <div className="w-full sm:max-w-xs lg:hidden">
        <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} className="h-12 w-full px-4 text-base text-foreground">
          {tabs.map((t) => (
            <option key={t.id} value={t.id}>{t.waiting ? `${t.label} (${t.waiting} waiting)` : t.count !== undefined ? `${t.label} (${t.count})` : t.label}</option>
          ))}
        </Select>
      </div>
      {pills}
    </>
  )
}
