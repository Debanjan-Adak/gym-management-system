import type { Icon } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { useAim } from './pager'
import { inPlace } from './SideNav'

export type Tab = { to: string; label: string; Icon: Icon; also?: string[]; /** Things waiting there. Hidden at 0. */ count?: number }

// Only Chromium draws an SVG filter in backdrop-filter. Safari and Firefox accept the syntax and draw nothing, so @supports cannot
// tell; userAgentData exists in Chromium alone. Elsewhere the strip blurs only.
const bends = 'userAgentData' in navigator

/** How far the strip reaches past the screen's edge: the 3rem in .scroll-edge. */
const OVERHANG = 48

/** The bending map, at the screen's own pixel size so it has no steps: red moves a pixel sideways, green up or down, 128 not at all
 *  (32px from 0 to 255). Rows crowd together towards the screen's edge, like a page curving away over a rounded rim, and near the
 *  sides it also curves outwards. It starts with no slope at all, and the pull up is kept small (7px) so a round face stays round. */
function lensMap(width: number, height: number) {
  const k = window.devicePixelRatio
  const c = document.createElement('canvas')
  c.width = Math.ceil(width * k)
  c.height = Math.ceil(height * k)
  const g = c.getContext('2d')
  if (!g) return ''
  const img = g.createImageData(c.width, c.height)
  const edge = height - OVERHANG
  const ease = (u: number) => u * u * (3 - 2 * u)
  for (let y = 0; y < c.height; y++) {
    const t = Math.min(1, (y + 0.5) / k / edge)
    const dy = -7 * (t < 0.7 ? ease(t / 0.7) : 1 - ease((t - 0.7) / 0.3))
    const green = Math.round(128 + (dy / 32) * 255)
    for (let x = 0; x < c.width; x++) {
      const px = (x + 0.5) / k
      const near = Math.max(0, 1 - Math.min(px, width - px) / 40)
      const dx = 8 * t * t * near ** 1.5 * (px < width / 2 ? 1 : -1)
      img.data.set([Math.round(128 + (dx / 32) * 255), green, 128, 255], (y * c.width + x) * 4)
    }
  }
  g.putImageData(img, 0, 0)
  return c.toDataURL()
}

/** The glass along the bottom of the screen, from the middle of the tab bar down (.scroll-edge in index.css). */
function ScrollEdge() {
  const ref = useRef<HTMLDivElement>(null)
  const [lens, setLens] = useState<{ width: number; height: number; map: string }>()
  // A filter in backdrop-filter is measured in px, so the map is redrawn when the strip changes size (turning the phone, a safe area).
  useEffect(() => {
    const el = ref.current
    if (!bends || !el) return
    const watch = new ResizeObserver(() => {
      const box = el.getBoundingClientRect()
      const width = Math.ceil(box.width)
      const height = Math.ceil(box.height)
      // Hidden on a PC: nothing to draw.
      setLens(width && height > OVERHANG ? { width, height, map: lensMap(width, height) } : undefined)
    })
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  return (
    <div ref={ref} aria-hidden="true" className={`scroll-edge ${lens ? 'scroll-bends' : ''} pointer-events-none fixed inset-x-0 z-[15] lg:hidden`}>
      {lens && (
        <>
          <svg width="0" height="0" className="absolute">
            <filter id="edge-lens" x="0" y="0" width={lens.width} height={lens.height} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
              <feImage href={lens.map} x="0" y="0" width={lens.width} height={lens.height} preserveAspectRatio="none" result="map" />
              <feDisplacementMap in="SourceGraphic" in2="map" scale="32" xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </svg>
          <b className="scroll-lens" />
        </>
      )}
      <i /><i /><i />
    </div>
  )
}

/** The phone/tablet tab bar: one floating pill of near-black smoked glass, only as wide as its round icon buttons (no text); the selected one
 *  sits on a sliding accent circle. Pressing the tab you are already on
 *  stays there and goes back to the top. Under its lower half the page bends and blurs (ScrollEdge). */
export function BottomTabs({ tabs, label, className = 'max-w-3xl' }: { tabs: Tab[]; label: string; className?: string }) {
  const { pathname } = useLocation()
  const more = tabs[tabs.length - 1]
  // A page that belongs to no tab keeps the tab it was opened from; opened on its own, it is under More.
  const own = tabs.findIndex((t) => inPlace(pathname, t.to, t === more ? undefined : t.also))
  const [held, setHeld] = useState(tabs.length - 1)
  if (own >= 0 && own !== held) setHeld(own)
  // A swipe already on its way to a page marks it before the address changes.
  const aim = useAim()
  const aimed = tabs.findIndex((t) => t.to === aim)
  const active = aimed >= 0 ? aimed : own >= 0 ? own : held

  return (
    <>
    {/* Under the bar (z-40) and the Ask button (z-30), above what scrolls in the page. */}
    <ScrollEdge />
    <nav
      aria-label={label}
      data-tabs
      className={`fixed inset-x-[min(1rem,16px)] bottom-[max(env(safe-area-inset-bottom),min(1rem,16px))] z-40 mx-auto lg:hidden ${className}`}
    >
      <div style={{ gridTemplateColumns: `repeat(${tabs.length}, var(--tab))` }} className="[--tab:min(3.5rem,56px)] max-[350px]:[--tab:min(3rem,48px)] [--gap:min(0.25rem,4px)] [--pad:min(0.5rem,8px)] relative mx-auto grid w-fit gap-[var(--gap)] rounded-full tab-glass p-[var(--pad)]">
        {/* The filled circle slides to the selected tab (transform only): one step is a button (56px, 48px on the narrowest phones) and the 4px gap. All in px at most, so
        large text does not push the last tabs off the screen. */}
        <span aria-hidden="true" className="pointer-events-none absolute left-[var(--pad)] top-[var(--pad)] size-[var(--tab)] rounded-full bg-[var(--accent)] transition-transform duration-[var(--dur-press)] ease-[var(--ease-in-out)] motion-reduce:transition-none" style={{ transform: `translateX(calc(${active} * (var(--tab) + var(--gap))))` }} />
      {tabs.map(({ to, label: text, Icon, count }, i) => {
        // Only the tab the circle sits on is selected.
        const on = i === active
        return (
          <NavLink
            key={to}
            to={to}
            onClick={(e) => {
              if (pathname !== to) return
              e.preventDefault()
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            aria-label={count ? `${text}, ${count} waiting` : text}
            className="relative grid h-[var(--tab)] min-w-0 place-items-center"
          >
            {() => (
              <span className={`relative grid size-[var(--tab)] place-items-center rounded-full transition-colors duration-[var(--dur-press)] motion-reduce:transition-none ${on ? 'text-accent-foreground' : 'text-[var(--tabs-fg)]'}`}>
                <Icon size={28} weight={on ? 'fill' : 'regular'} aria-hidden="true" />
                {!!count && <span key={count} aria-hidden="true" className={`kit-bubble absolute right-0 top-0 grid h-[min(1.25rem,20px)] min-w-[min(1.25rem,20px)] place-items-center rounded-full px-1 text-[length:min(0.875rem,14px)] leading-[min(1.25rem,20px)] font-bold tabular-nums ${on ? 'bg-black text-white' : 'bg-accent text-accent-foreground'}`}>{count > 9 ? '9+' : count}</span>}
              </span>
            )}
          </NavLink>
        )
      })}
      </div>
    </nav>
    </>
  )
}
