import { ArrowsClockwise } from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { backTarget } from './navTrail'

// Product rule: swipe LEFT goes back, pull DOWN refreshes. (Opposite of the iOS edge-swipe convention;
// flip BACK_DIRECTION if that ever changes.)
const BACK_DIRECTION: 'left' | 'right' = 'left'
const SWIPE_MIN_PX = 80
const SWIPE_MAX_MS = 600
const PULL_TRIGGER_PX = 64
const PULL_MAX_PX = 96

/** True if the touch started where horizontal movement or typing has its own meaning. */
function isGestureSafe(target: EventTarget | null): boolean {
  let el = target instanceof HTMLElement ? target : null
  while (el && el !== document.body) {
    if (el.matches('input, textarea, select, [contenteditable], [data-no-swipe]')) return false
    const style = getComputedStyle(el)
    if ((style.overflowX === 'auto' || style.overflowX === 'scroll') && el.scrollWidth > el.clientWidth) return false
    el = el.parentElement
  }
  return true
}

export function GestureShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const start = useRef<{ x: number; y: number; t: number; atTop: boolean; safe: boolean } | null>(null)
  const pullRef = useRef(0)
  const busy = useRef(false)

  useEffect(() => {
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return (start.current = null)
      const t = e.touches[0]
      start.current = { x: t.clientX, y: t.clientY, t: Date.now(), atTop: window.scrollY <= 0, safe: isGestureSafe(e.target) }
    }

    const onMove = (e: TouchEvent) => {
      const s = start.current
      if (!s || !s.atTop || !s.safe || busy.current) return
      const t = e.touches[0]
      const dy = t.clientY - s.y
      const dx = t.clientX - s.x
      if (dy > 0 && dy > Math.abs(dx)) {
        pullRef.current = Math.min(dy * 0.5, PULL_MAX_PX)
        setPull(pullRef.current)
      }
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
        pullRef.current = 0
        const minVisible = new Promise((r) => setTimeout(r, 500))
        await Promise.allSettled([queryClient.invalidateQueries(), minVisible])
        setRefreshing(false)
        setPull(0)
        busy.current = false
        return
      }
      pullRef.current = 0
      setPull(0)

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
    document.addEventListener('touchcancel', () => {
      start.current = null
      pullRef.current = 0
      setPull(0)
    })
    return () => {
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
    }
  }, [navigate, queryClient])

  return (
    <>
      <div
        aria-hidden={!refreshing}
        role="status"
        className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center"
        style={{ transform: `translateY(${pull - 48}px)`, opacity: Math.min(pull / PULL_TRIGGER_PX, 1) }}
      >
        <span className="mt-2 flex size-10 items-center justify-center rounded-full border bg-card">
          <ArrowsClockwise size={20} className={refreshing ? 'animate-spin' : ''} style={refreshing ? undefined : { transform: `rotate(${pull * 3}deg)` }} aria-hidden="true" />
        </span>
        {refreshing && <span className="sr-only">Refreshing</span>}
      </div>
      {children}
    </>
  )
}
