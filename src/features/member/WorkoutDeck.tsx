import { useRubberBand } from '@/lib/useRubberBand'
import { CaretLeft, CaretRight } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useMyTrainer } from './api'
import { shortDate } from './dates'
import { setsText } from './sets'
import type { Workout } from './WorkoutsPage'

/** More than this and the dots give way to "3 of 20". */
const MAX_DOTS = 8

/** The workouts waiting for you, side by side, oldest first. The platform does the scrolling and the snapping.
 *  `answer`: the Done and Not right buttons of a card. */
export function WorkoutDeck({ list, answer }: { list: Workout[]; answer: (id: string) => ReactNode }) {
  const cards = [...list].sort((a, b) => a.session_date.localeCompare(b.session_date))
  const track = useRef<HTMLUListElement>(null)
  useRubberBand(track)
  const [seen, setSeen] = useState(0)
  // Where the arrows are heading, so quick presses add up while the scroll is still moving.
  const goal = useRef<number | null>(null)
  const count = cards.length
  const at = Math.min(seen, count - 1)
  const trainer = useMyTrainer().data?.display_name

  useEffect(() => {
    const el = track.current
    if (!el) return
    const watch = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.intersectionRatio < 0.6) continue
        const i = Array.prototype.indexOf.call(el.children, e.target)
        setSeen(i)
        if (i === goal.current) goal.current = null
      }
    }, { root: el, threshold: 0.6 })
    for (const li of el.children) watch.observe(li)
    return () => watch.disconnect()
  }, [count])

  const go = (step: number) => {
    const el = track.current
    if (!el) return
    const next = Math.max(0, Math.min(count - 1, (goal.current ?? at) + step))
    goal.current = next
    const li = el.children[next] as HTMLElement
    const first = el.children[0] as HTMLElement
    el.scrollTo({ left: li.offsetLeft - first.offsetLeft, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  // A finger or a wheel takes over from the arrows.
  const release = () => { goal.current = null }
  const arrow = 'kit-tone-ink kit-card kit-press grid size-12 shrink-0 place-items-center rounded-full disabled:opacity-40'

  return (
    <section aria-label="Workouts to do" className="flex min-w-0 flex-col gap-2">
      <ul
        ref={track}
        data-no-swipe={count > 1 || undefined}
        onPointerDown={release}
        onTouchStart={release}
        onWheel={release}
        className="flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-none [scrollbar-width:none]"
      >
        {cards.map((w) => (
          <li key={w.id} data-no-swipe={count > 1 || undefined}
            className={`kit-tone-orange kit-card flex min-h-72 shrink-0 snap-start flex-col gap-4 rounded-[var(--radius-lg)] p-4 last:snap-end w-full`}>
            <div>
              <p className="text-base font-semibold">{shortDate(w.session_date)}</p>
              <h2 className="mt-1 break-words text-4xl font-black leading-none">{w.title ?? 'Workout'}</h2>
            </div>
            <ul className="flex flex-col gap-2">
              {[...w.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order).map((e) => (
                <li key={e.id} className="flex min-h-12 items-center justify-between gap-3 rounded-[var(--radius-md)] bg-black/10 px-4 py-2 text-base font-semibold">
                  <span className="min-w-0 break-words">{e.exercise_name}</span>
                  <span className="shrink-0 text-right tabular-nums">{[setsText(e), e.weight_kg ? `${e.weight_kg} kg` : ''].filter(Boolean).join(', ')}</span>
                </li>
              ))}
            </ul>
            {w.trainer_notes && <p className="text-base"><span className="font-bold">{trainer ?? 'Trainer'}:</span> {w.trainer_notes}</p>}
            <div className="mt-auto">{answer(w.id)}</div>
          </li>
        ))}
      </ul>
      {count > 1 && (
        <div className="flex items-center justify-between gap-2">
          <button type="button" aria-label="Previous workout" disabled={at === 0} onClick={() => go(-1)} className={arrow}><CaretLeft size={24} weight="bold" aria-hidden="true" /></button>
          <p className="sr-only" aria-live="polite">Workout {at + 1} of {count}</p>
          {count > MAX_DOTS ? <p aria-hidden="true" className="text-base font-bold tabular-nums">{at + 1} of {count}</p> : (
            <div aria-hidden="true" className="flex items-center">
              {cards.map((w, i) => (
                <span key={w.id} className="relative grid h-2 w-6 place-items-center">
                  <span className="size-2 rounded-full bg-foreground/30" />
                  <span className={`absolute inset-0 rounded-full transition-[background-color,transform] duration-150 motion-reduce:transition-none ${i === at ? 'bg-accent' : 'scale-50 bg-transparent'}`} />
                </span>
              ))}
            </div>
          )}
          <button type="button" aria-label="Next workout" disabled={at === count - 1} onClick={() => go(1)} className={arrow}><CaretRight size={24} weight="bold" aria-hidden="true" /></button>
        </div>
      )}
    </section>
  )
}
