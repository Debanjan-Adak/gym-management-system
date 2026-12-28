import { CaretDown, CaretUp } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router'
import { buzz } from '@/lib/motion'
import { isLong, labelAt, type Mark } from '@/lib/scroll-marks'

const SIZE = 56
/** Stays this long after the last scroll. */
const REST_MS = 1200

/**
 * Where you are in a long list: a round handle at the right edge with the date (or group) beside it, seen only while scrolling.
 * Drag the handle to move fast. It works for the page and for any box or window that scrolls: rows say what they are with
 * `data-mark`, and a list shorter than a screen and a half shows nothing. Lists in pages of ten need no marks.
 * Hidden from screen readers and the keyboard, which have headings and Page Down.
 */
export function ScrollMarker() {
  const { pathname } = useLocation()
  const root = useRef<HTMLDivElement>(null)
  const handle = useRef<HTMLDivElement>(null)
  const bubble = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const el = root.current!
    const grip = handle.current!
    const text = bubble.current!
    let box: Element | null = null
    let frame = 0
    let timer = 0
    let grab: number | null = null // How far below the handle's top the finger took hold.

    const hide = () => { delete el.dataset.on }
    const rest = () => {
      clearTimeout(timer)
      timer = window.setTimeout(() => (grab !== null || grip.matches(':hover') ? rest() : hide()), REST_MS)
    }
    /** The heights the handle's top moves between: clear of the title row and the tab bar, or the scrolling box itself. */
    const track = (b: Element) => {
      if (b === document.scrollingElement) return { from: 72, to: innerHeight - SIZE - (innerWidth < 1024 ? 112 : 24) }
      const r = b.getBoundingClientRect()
      return { from: r.top + 8, to: r.bottom - SIZE - 8 }
    }
    const draw = () => {
      frame = 0
      const b = box
      if (!b?.isConnected) return hide()
      const range = b.scrollHeight - b.clientHeight
      const marks: Mark[] = range < b.clientHeight || (b.scrollTop <= 8 && grab === null) ? []
        : [...b.querySelectorAll<HTMLElement>('[data-mark]')].flatMap((m) => {
          const r = m.getBoundingClientRect()
          return r.height ? [{ label: m.dataset.mark!, top: r.top, bottom: r.bottom }] : []
        })
      if (!isLong(marks, b.clientHeight)) return hide()
      const { from, to } = track(b)
      const y = from + (to - from) * Math.min(1, Math.max(0, b.scrollTop / range))
      const label = labelAt(marks, y + SIZE / 2)
      if (grab !== null && label && label !== text.textContent) buzz(5)
      if (label) text.textContent = label
      text.toggleAttribute('data-none', !label)
      el.style.zIndex = b.closest('[role=dialog]') ? '62' : '30'
      // A box short of the screen's edge (a chat on a PC) keeps the handle inside itself.
      const gap = b === document.scrollingElement ? 0 : document.documentElement.clientWidth - b.getBoundingClientRect().left - b.clientLeft - b.clientWidth
      el.style.right = gap > 0 ? `${gap + 10}px` : ''
      el.style.transform = `translateY(${y}px)`
      el.dataset.on = ''
      rest()
    }
    const onScroll = (e: Event) => {
      box = e.target === document ? document.scrollingElement : e.target as Element
      frame ||= requestAnimationFrame(draw)
    }

    const down = (e: PointerEvent) => {
      if (e.button) return
      grab = e.clientY - grip.getBoundingClientRect().top
      grip.setPointerCapture(e.pointerId)
      el.dataset.held = ''
    }
    const move = (e: PointerEvent) => {
      if (grab === null || !box) return
      const { from, to } = track(box)
      const at = Math.min(1, Math.max(0, (e.clientY - grab - from) / (to - from)))
      box.scrollTo({ top: at * (box.scrollHeight - box.clientHeight), behavior: 'instant' })
    }
    const up = () => { grab = null; delete el.dataset.held; rest() }
    // The page's own pull and swipe (GestureShell) listen on the document: a drag here is neither.
    const own = (e: TouchEvent) => e.stopPropagation()

    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    grip.addEventListener('pointerdown', down)
    grip.addEventListener('pointermove', move)
    grip.addEventListener('pointerup', up)
    grip.addEventListener('pointercancel', up)
    grip.addEventListener('touchstart', own, { passive: true })
    return () => {
      hide()
      delete el.dataset.held
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      document.removeEventListener('scroll', onScroll, { capture: true })
      grip.removeEventListener('pointerdown', down)
      grip.removeEventListener('pointermove', move)
      grip.removeEventListener('pointerup', up)
      grip.removeEventListener('pointercancel', up)
      grip.removeEventListener('touchstart', own)
    }
  }, [pathname])

  return createPortal(
    <div ref={root} aria-hidden="true" className="scroll-marker">
      <p ref={bubble} className="scroll-marker-label max-w-[calc(100vw-6rem)] overflow-hidden text-ellipsis" />
      <div ref={handle} className="scroll-marker-handle"><CaretUp size={16} weight="fill" /><CaretDown size={16} weight="fill" /></div>
    </div>,
    document.body,
  )
}
