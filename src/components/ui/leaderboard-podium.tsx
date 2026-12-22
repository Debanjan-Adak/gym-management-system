import { Crown } from '@phosphor-icons/react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Score } from '@/components/ui/leaderboard-score'
import { EASE_OUT, calm, gsap } from '@/lib/motion'

export type PodiumPlace = { rank: number; name: string; isMe: boolean; value?: number; extra?: ReactNode }

const initials = (name: string) => name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()

const HEIGHT: Record<number, string> = { 1: 'h-40', 2: 'h-28', 3: 'h-20' }
const SHORT: Record<number, string> = { 1: 'h-14', 2: 'h-10', 3: 'h-8' }
/** Stepped shades of the card's own colour: the higher the place, the deeper the column. */
const SHADE: Record<number, number> = { 1: 24, 2: 16, 3: 10 }

/** Plays the entrance the first time the podium is on screen. A new `playKey` (another board) only moves the columns
 *  from their old heights to the new ones. */
function useEntrance(playKey: string) {
  const root = useRef<HTMLOListElement>(null)
  const seen = useRef<{ key: string; heights: number[] }>(null)
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const columns = () => [0, 1, 2].map((i) => el.querySelector<HTMLElement>(`[data-column="${i}"]`))
    const before = seen.current
    const remember = () => { seen.current = { key: playKey, heights: columns().map((c) => c?.offsetHeight ?? 0) } }
    if (calm()) return remember

    if (before && before.key !== playKey) {
      const ctx = gsap.context(() => {
        columns().forEach((c, i) => {
          if (c && c.offsetHeight) gsap.from(c, { scaleY: before.heights[i] / c.offsetHeight, transformOrigin: 'bottom', duration: 0.4, ease: EASE_OUT, clearProps: 'transform' })
        })
      }, el)
      return () => { remember(); ctx.revert() }
    }

    let timeline: gsap.core.Timeline
    const ctx = gsap.context(() => {
      timeline = gsap.timeline({ paused: true })
      // Third rises first, then second, then first.
      ;[2, 1, 0].forEach((slot, order) => {
        const at = order * 0.09
        const column = el.querySelector(`[data-column="${slot}"]`)
        const head = el.querySelector(`[data-head="${slot}"]`)
        if (column) timeline.from(column, { scaleY: 0, transformOrigin: 'bottom', duration: 0.4, ease: EASE_OUT, clearProps: 'transform' }, at)
        if (head) timeline.from(head, { y: -24, scale: 0.6, autoAlpha: 0, duration: 0.3, ease: 'back.out(0.7)', clearProps: 'all' }, at + 0.3)
      })
      const crown = el.querySelector('[data-crown]')
      if (crown) timeline.from(crown, { y: -24, autoAlpha: 0, duration: 0.25, ease: EASE_OUT, clearProps: 'all' }, 0.75)
      el.querySelectorAll('[data-up]').forEach((arrow) => timeline.to(arrow, { keyframes: { y: [0, -4, 0, -4, 0] }, duration: 0.4, ease: 'none', clearProps: 'transform' }, 0.95))
    }, el)
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      timeline.play()
      watch.disconnect()
    }, { threshold: 0.2 })
    watch.observe(el)
    return () => { watch.disconnect(); remember(); ctx.revert() }
  }, [playKey])
  return root
}

/** Second, first, third: an avatar and name on top of a column that rises from the bottom of the card. Heights follow the
 *  rank, so members who share a rank stand level. Takes its colours from the card around it. `compact` is the Home slide. */
export function Podium({ places, playKey = '', compact }: { places: PodiumPlace[]; playKey?: string; compact?: boolean }) {
  const root = useEntrance(playKey)
  return (
    <ol ref={root} aria-label="Top three" className="grid grid-cols-3 items-end gap-2">
      {[1, 0, 2].map((slot) => {
        const p = places[slot]
        if (!p) return <li key={slot} aria-hidden="true" />
        const place = Math.min(p.rank, 3)
        const size = compact ? (slot === 0 ? 'size-14 text-lg' : 'size-11 text-base') : slot === 0 ? 'size-20 text-2xl' : 'size-16 text-xl'
        return (
          <li key={slot} className="flex min-w-0 flex-col items-center text-center">
            <div data-head={slot} className="flex w-full flex-col items-center gap-1 pb-2">
              {slot === 0 && <span data-crown><Crown size={compact ? 20 : 28} weight="fill" aria-hidden="true" /></span>}
              <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-[var(--occ-fg)] font-black text-[var(--kit-bg)] ${size} ${p.isMe ? 'ring-4 ring-white' : ''}`}>{initials(p.name)}</span>
              {/* Wraps between first name and initial: a name is never cut. */}
              <span className="w-full break-words text-base font-bold leading-5">{p.isMe ? 'You' : compact ? p.name.split(' ')[0] : p.name}</span>
              <span className="sr-only">rank {p.rank}</span>
              {p.value !== undefined && (
                <span className="rounded-full bg-[var(--occ-fg)] px-2 text-base font-bold leading-6 text-white"><Score value={p.value} delay={0.3} /></span>
              )}
              {p.extra}
            </div>
            <div
              data-column={slot}
              aria-hidden="true"
              style={{ background: `color-mix(in srgb, var(--occ-fg) ${SHADE[place]}%, transparent)` }}
              className={`flex w-full justify-center rounded-t-[var(--radius-md)] ${compact ? 'rounded-b-[var(--radius-sm)] pt-1' : 'pt-2'} ${(compact ? SHORT : HEIGHT)[place]}`}
            >
              <span className={`dot-num ${compact ? 'text-2xl' : 'text-6xl'}`}>{p.rank}</span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
