import { X } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useGuide } from './store'

const visible = (el: Element) => {
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'
}
const firstVisible = (selectors: string[]) => {
  for (const s of selectors) {
    const el = [...document.querySelectorAll(s)].find(visible)
    if (el) return el
  }
  return null
}

type Found = { el: Element; rect: DOMRect; final: boolean; text: string }

/** Dims the screen except the one control to tap, rings it, and says what to do. The member does the tapping; the guide
 *  moves on when the right control is tapped. Pointer events pass through everywhere except the little card. */
export function GuideOverlay() {
  const { task, step, next, stop } = useGuide()
  const [found, setFound] = useState<Found | null>(null)
  const current = task?.steps[step]
  const finished = !!task && step >= task.steps.length

  // Keep finding the control: pages and menus change under the guide.
  useEffect(() => {
    if (!current) { setFound(null); return }
    const look = () => {
      if (current.skipIf && firstVisible([current.skipIf])) return next()
      const target = document.querySelector(current.find) && firstVisible([current.find])
      if (target) return setFound({ el: target, rect: target.getBoundingClientRect(), final: true, text: current.text })
      const via = current.via && firstVisible(current.via.find)
      if (via) return setFound({ el: via, rect: via.getBoundingClientRect(), final: false, text: current.via!.text })
      setFound(null)
    }
    look()
    const id = window.setInterval(look, 150)
    return () => window.clearInterval(id)
  }, [current, next])

  // Bring the control into view once when it first shows.
  const el = found?.el
  useEffect(() => {
    if (!el) return
    const r = el.getBoundingClientRect()
    if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [el])

  // Move on when the member taps the control the guide pointed at.
  useEffect(() => {
    if (!found?.final) return
    const target = found.el
    const onClick = (e: MouseEvent) => { if (target.contains(e.target as Node)) window.setTimeout(next, 0) }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [found, next])

  useEffect(() => {
    if (!task) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') stop() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [task, stop])

  if (!task) return null
  const total = task.steps.length
  const cardW = Math.min(288, window.innerWidth - 24)

  if (finished) {
    return createPortal(
      <div role="dialog" aria-label="Guide finished" className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[71] mx-auto flex max-w-sm flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4 shadow-lg shadow-black/40 lg:bottom-6 lg:left-auto lg:right-6 lg:mx-0">
        <p className="font-semibold">{task.done}</p>
        <button type="button" onClick={stop} className="h-11 rounded-full bg-accent px-5 text-sm font-semibold text-accent-foreground">Done</button>
      </div>,
      document.body,
    )
  }

  const r = found?.rect
  const pad = 6
  const round = r && Math.abs(r.width - r.height) < 6
  const above = r ? r.top > window.innerHeight / 2 : false
  const left = r ? Math.min(Math.max(r.left + r.width / 2 - cardW / 2, 12), window.innerWidth - cardW - 12) : 12

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[70]" role="presentation">
      {r && (
        <>
          <div
            aria-hidden="true"
            className="absolute shadow-[0_0_0_9999px_rgb(0_0_0/0.6)]"
            style={{ left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2, borderRadius: round ? 9999 : 18 }}
          />
          <div
            aria-hidden="true"
            className="absolute animate-pulse border-[3px] border-accent motion-reduce:animate-none"
            style={{ left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2, borderRadius: round ? 9999 : 18 }}
          />
        </>
      )}
      <div
        role="status"
        className="pointer-events-auto absolute flex flex-col gap-2 rounded-[var(--radius-lg)] border bg-card p-4 shadow-lg shadow-black/40"
        style={{
          width: cardW,
          left: r ? left : undefined,
          ...(r ? (above ? { bottom: window.innerHeight - r.top + pad + 12 } : { top: r.bottom + pad + 12 }) : { bottom: 96, left: 12 }),
        }}
      >
        <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>{total > 1 ? `Step ${Math.min(step + 1, total)} of ${total}` : ''}</span>
          <button type="button" onClick={stop} aria-label="Stop the guide" className="grid size-8 place-items-center rounded-full hover:bg-foreground/10">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <p className="text-base font-semibold">{found?.text ?? 'Looking for it…'}</p>
      </div>
    </div>,
    document.body,
  )
}
