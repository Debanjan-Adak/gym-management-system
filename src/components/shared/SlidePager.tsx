import { CaretLeft, CaretRight } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { calm } from '@/lib/motion'
import { useRubberBand } from '@/lib/useRubberBand'

const EVERY_MS = 6000

/** Swipeable pages with round dots, on native scroll snap. Each page fills the width and carries its own dots, so they move with it.
 *  `dots`: at the bottom right of each page, at its top right, or on a line of their own under what the page shows. A PC also gets previous and next buttons.
 *  `still`: for the inside of one card. The dots stay in place on a line under the pages, and only the pages slide.
 *  With `auto` it moves on its own until someone points at, touches, focuses, clicks or swipes it; then it stays still.
 *  It never moves on its own when the device asks for less motion. */
export function SlidePager({ label, pages, auto = false, dots = 'inside' }: { label: string; pages: { key: string; node: ReactNode }[]; auto?: boolean; dots?: 'inside' | 'top' | 'below' | 'still' }) {
  const track = useRef<HTMLDivElement>(null)
  useRubberBand(track)
  const [at, setAt] = useState(0)
  const [stopped, setStopped] = useState(false)
  const stop = () => setStopped(true)
  const go = (i: number, smooth = true) => {
    const el = track.current
    const page = el?.children[i] as HTMLElement | undefined
    if (el && page) el.scrollTo({ left: page.offsetLeft - (el.firstElementChild as HTMLElement).offsetLeft, behavior: smooth ? 'smooth' : 'auto' })
  }

  useEffect(() => {
    if (!auto || stopped || calm()) return
    const timer = window.setInterval(() => {
      if (!document.hidden) go((at + 1) % pages.length)
    }, EVERY_MS)
    return () => window.clearInterval(timer)
  }, [auto, stopped, at, pages.length])

  // Something new in front (tapping in at the door, say) is shown at once.
  const front = pages[0]?.key
  useEffect(() => go(0, false), [front])

  const many = pages.length > 1
  const still = dots === 'still'
  const arrow = 'kit-press pointer-events-auto hidden size-11 place-items-center rounded-full bg-[var(--occ-fg)] text-[var(--occ-on,#fff)] disabled:opacity-30 lg:grid'
  const controls = (n: number) => (
    <>
      <span aria-hidden="true" className="flex gap-2">
        {pages.map((q, i) => <span key={q.key} className={`size-2 rounded-full bg-current ${i === n ? '' : 'opacity-30'}`} />)}
      </span>
      <button type="button" aria-label="Previous" disabled={n === 0} onClick={() => go(n - 1, !calm())} className={arrow}><CaretLeft size={20} weight="bold" aria-hidden="true" /></button>
      <button type="button" aria-label="Next" disabled={n === pages.length - 1} onClick={() => go(n + 1, !calm())} className={arrow}><CaretRight size={20} weight="bold" aria-hidden="true" /></button>
    </>
  )
  return (
    <section aria-label={label} className="h-full min-w-0" onPointerEnter={stop} onPointerDown={stop} onClickCapture={stop} onTouchStart={stop} onFocusCapture={stop} onWheel={stop} onKeyDown={stop}>
      <div
        ref={track}
        data-no-swipe
        onScroll={(e) => setAt(Math.min(pages.length - 1, Math.round(e.currentTarget.scrollLeft / (e.currentTarget.firstElementChild?.clientWidth || 1))))}
        className="flex h-full snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-none [scrollbar-width:none]"
      >
        {pages.map((p, n) => (
          <div key={p.key} className="w-full min-w-0 shrink-0 snap-start">
            <div className={`relative h-full [&>.kit-block]:h-full ${many && !still ? 'kit-page' : ''} ${many && dots === 'below' ? '[&>.kit-block]:pb-12 lg:[&>.kit-block]:pb-16' : ''}`}>
              {p.node}
              {many && !still && (
                <div className={`pointer-events-none absolute right-4 z-10 flex h-11 items-center gap-2 text-[var(--occ-fg)] ${dots === 'top' ? 'top-2' : dots === 'below' ? 'bottom-0 lg:bottom-4' : 'bottom-4'}`}>
                  {controls(n)}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      {many && still && <div className="mt-2 flex items-center justify-end gap-2 px-4 text-[var(--occ-fg)]">{controls(at)}</div>}
    </section>
  )
}
