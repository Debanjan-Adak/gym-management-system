import { ArrowsClockwise } from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { buzz } from '@/lib/motion'
import { backTarget } from './navTrail'

// Product rule: swipe LEFT goes back, pull DOWN refreshes, and the page stretches under the finger at both ends. (Opposite of the iOS edge-swipe convention;
// flip BACK_DIRECTION if that ever changes.)
const BACK_DIRECTION: 'left' | 'right' = 'left'
const SWIPE_MIN_PX = 80
const SWIPE_MAX_MS = 600
const PULL_TRIGGER_PX = 64
const PULL_MAX_PX = 110
/** How far the page gives for a pull of `d` px: easy at first, then harder. */
const stretch = (d: number) => (PULL_MAX_PX * d) / (d + 100)

const page = () => document.querySelector<HTMLElement>('[data-page]')

/** Moves the page under the finger, or springs it back. The bars around it stay put. */
function shift(y: number, spring = false) {
  const el = page()
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.style.transition = spring ? 'translate var(--dur-sheet) var(--ease-out)' : 'none'
  el.style.translate = y ? `0 ${y}px` : ''
}

/** While a refresh runs the circle's room is real space above the page, not a `translate`: a scroll closes it under the finger
 *  and the sticky title row still reaches its own place. Swapped in where the finger left the page, then it springs to rest. */
function openGap(from: number) {
  const el = page()
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  shift(from - PULL_TRIGGER_PX)
  el.style.marginTop = `${PULL_TRIGGER_PX}px`
  void el.offsetHeight
  shift(0, true)
}

/** Takes that room away without moving what is on screen: what had scrolled past comes off the scroll, the rest springs closed. */
function closeGap() {
  const el = page()
  if (!el?.style.marginTop) return
  const y = window.scrollY
  el.style.marginTop = ''
  window.scrollTo({ top: Math.max(0, y - PULL_TRIGGER_PX), behavior: 'instant' })
  if (y >= PULL_TRIGGER_PX) return
  shift(PULL_TRIGGER_PX - y)
  void el.offsetHeight
  shift(0, true)
}

/** While a refresh runs, a scroll carries the circle up into the middle of the stuck title row, over the distance the gap
 *  closes. Without a title row it ends as high as that row's middle would be. */
function liftCircle(circle: HTMLElement) {
  const box = circle.parentElement!
  const bar = [...document.querySelectorAll<HTMLElement>('[data-title-bar]')].find((e) => e.offsetHeight)
  const to = bar ? parseFloat(getComputedStyle(bar).top) + bar.offsetHeight / 2 : box.offsetTop + 24
  const from = box.offsetTop + PULL_TRIGGER_PX - 48 + circle.offsetTop + circle.offsetHeight / 2
  circle.style.translate = `0 ${Math.min(window.scrollY / PULL_TRIGGER_PX, 1) * (to - from)}px`
}

/** True if the touch started where horizontal movement or typing has its own meaning. */
function isGestureSafe(target: EventTarget | null): boolean {
  let el = target instanceof Element ? target : null
  while (el && el !== document.body) {
    if (el.matches('input, textarea, select, [contenteditable], [data-no-swipe], [data-swipe-tabs], [role=dialog]')) return false
    const style = getComputedStyle(el)
    if ((style.overflowX === 'auto' || style.overflowX === 'scroll') && el.scrollWidth > el.clientWidth) return false
    el = el.parentElement
  }
  return true
}

/** A pull may start anywhere on the page but in a dialog, a drum or a box that scrolls on its own. */
function canPull(target: EventTarget | null): boolean {
  let el = target instanceof Element ? target : null
  while (el && el !== document.body) {
    if (el.matches('textarea, select, [contenteditable], [role=dialog], [role=spinbutton], [role=menu]')) return false
    const style = getComputedStyle(el)
    if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight > el.clientHeight) return false
    el = el.parentElement
  }
  return true
}

export function GestureShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const start = useRef<{ x: number; y: number; t: number; atTop: boolean; atEnd: boolean; safe: boolean; vertical: boolean; moved?: boolean } | null>(null)
  const pullRef = useRef(0)
  const busy = useRef(false)
  const circle = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    /** Lets go without refreshing. A refresh already running is left as it is. */
    const release = () => {
      pullRef.current = 0
      if (busy.current) return
      setPull(0)
      shift(0, true)
    }
    const onStart = (e: TouchEvent) => {
      // With a window open the page behind takes no gesture, wherever the finger lands.
      if (e.touches.length !== 1 || document.getElementById('root')?.inert) return (start.current = null)
      const t = e.touches[0]
      start.current = { x: t.clientX, y: t.clientY, t: Date.now(), atTop: window.scrollY <= 0, atEnd: window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1, safe: isGestureSafe(e.target), vertical: canPull(e.target) }
    }

    const onMove = (e: TouchEvent) => {
      const s = start.current
      if (!s || !s.vertical || !(s.atTop || s.atEnd) || busy.current) return
      const t = e.touches[0]
      const dy = t.clientY - s.y
      const dx = t.clientX - s.x
      // A tap wobbles a few px. Moving the page for that takes the button out from under the finger, so a pull starts at 10px.
      if (!s.moved && (Math.abs(dy) < 10 || Math.abs(dx) >= Math.abs(dy))) return
      s.moved = true
      if (s.atEnd && dy < 0) return shift(-stretch(-dy))
      const before = pullRef.current
      pullRef.current = s.atTop && dy > 0 ? stretch(dy) : 0
      // Felt once at the point where letting go refreshes.
      if (before < PULL_TRIGGER_PX && pullRef.current >= PULL_TRIGGER_PX) buzz()
      setPull(pullRef.current)
      shift(pullRef.current)
    }

    const onEnd = async (e: TouchEvent) => {
      const s = start.current
      start.current = null
      if (!s) return
      const t = e.changedTouches[0]
      const dx = t.clientX - s.x
      const dy = t.clientY - s.y

      // Pull to refresh
      if (pullRef.current >= PULL_TRIGGER_PX && !busy.current) {
        busy.current = true
        setRefreshing(true)
        setPull(PULL_TRIGGER_PX)
        openGap(pullRef.current)
        const lift = () => { if (circle.current) liftCircle(circle.current) }
        window.addEventListener('scroll', lift, { passive: true })
        pullRef.current = 0
        const minVisible = new Promise((r) => setTimeout(r, 500))
        await Promise.allSettled([queryClient.invalidateQueries(), minVisible])
        setRefreshing(false)
        window.removeEventListener('scroll', lift)
        setPull(0)
        if (circle.current) circle.current.style.translate = ''
        closeGap()
        busy.current = false
        return
      }
      release()

      // Swipe back
      const horizontal = Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - s.t <= SWIPE_MAX_MS
      const rightDirection = BACK_DIRECTION === 'left' ? dx < 0 : dx > 0
      // Same target as the Back button (see navTrail.ts); null on tab pages, so the swipe never leaves the app.
      const target = backTarget(window.location.pathname)
      if (horizontal && rightDirection && s.safe && target) navigate(target)
    }

    document.addEventListener('touchstart', onStart, { passive: true })
    document.addEventListener('touchmove', onMove, { passive: true })
    document.addEventListener('touchend', onEnd)
    const onCancel = () => {
      start.current = null
      release()
    }
    document.addEventListener('touchcancel', onCancel)
    return () => {
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', onCancel)
    }
  }, [navigate, queryClient])

  // Another page during a refresh takes neither the circle nor its room with it; the refresh carries on.
  const { pathname } = useLocation()
  useLayoutEffect(() => {
    if (!busy.current) return
    const el = page()
    if (el) el.style.marginTop = ''
    setPull(0)
  }, [pathname])

  return (
    <>
      <div
        aria-hidden={!refreshing}
        role="status"
        className="pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-50 flex justify-center"
        style={{ transform: `translateY(${pull - 48}px)`, opacity: Math.min(pull / PULL_TRIGGER_PX, 1) }}
      >
        <span ref={circle} className="mt-2 flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <ArrowsClockwise size={20} className={refreshing ? 'motion-safe:animate-spin motion-reduce:animate-pulse' : ''} style={refreshing ? undefined : { transform: `rotate(${pull * 3}deg)` }} aria-hidden="true" />
        </span>
        {refreshing && <span className="sr-only">Refreshing</span>}
      </div>
      {children}
    </>
  )
}
