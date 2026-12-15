import { useLayoutEffect, useRef, useState } from 'react'
import { Select } from '@/components/shared/Select'

// Adaptive filter: up to 3 short options stay a segmented pill control (it shrinks to fit, never scrolls). More than 3 become one
// dropdown showing the current choice and its count on screens under 1024px, and pills (wrapping) on wide screens.
export function FilterTabs<T extends string>({
  tabs, value, onChange, label,
}: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (id: T) => void; label: string }) {
  const many = tabs.length > 3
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
  const pills = (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      className={`${many ? 'hidden lg:flex' : 'flex'} relative isolate max-w-full flex-wrap rounded-3xl bg-secondary p-1 ${many ? 'w-fit' : 'w-full sm:w-fit'}`}
    >
      {pill && (
        <span
          aria-hidden="true"
          className={`absolute left-0 top-0 -z-10 rounded-full bg-foreground motion-reduce:transition-none ${pill.moved ? 'transition-[transform,width,height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]' : ''}`}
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
            onClick={() => onChange(t.id)}
            className={`flex h-10 min-w-0 flex-auto items-center justify-center gap-1.5 rounded-full px-2 text-sm font-medium transition-colors duration-300 sm:flex-none sm:gap-2 sm:px-4 ${on ? `text-background ${pill ? '' : 'bg-foreground'}` : 'text-muted-foreground hover:text-foreground'}`}
          >
            <span className="truncate">{t.label}</span>
            {t.count !== undefined && <span className="tabular-nums leading-none">{t.count}</span>}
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
            <option key={t.id} value={t.id}>{t.count !== undefined ? `${t.label} (${t.count})` : t.label}</option>
          ))}
        </Select>
      </div>
      {pills}
    </>
  )
}
