import { ArrowRight } from '@phosphor-icons/react'
import { useRef, useState, type PointerEvent } from 'react'
import { buzz } from '@/lib/motion'
import { Spinner } from '@/components/ui/spinner'

/** The thumb (48px) and the 4px around it. */
const THUMB = 56
/** Let go this far along and it counts. */
const ENOUGH = 0.85

/** Slide the round button to the far end to confirm. Letting go early sends it back. From the keyboard or a screen reader
 *  the button is simply pressed. */
export function SlideConfirm({ label, busy, disabled, onDone }: { label: string; busy?: boolean; disabled?: boolean; onDone: () => void }) {
  const track = useRef<HTMLDivElement>(null)
  const from = useRef<number | null>(null)
  const [at, setAt] = useState(0)
  const [dragging, setDragging] = useState(false)
  const room = () => (track.current?.clientWidth ?? THUMB) - THUMB
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || busy) return
    e.currentTarget.setPointerCapture(e.pointerId)
    from.current = e.clientX
    setDragging(true)
  }
  const move = (e: PointerEvent) => {
    if (from.current !== null) setAt(Math.min(room(), Math.max(0, e.clientX - from.current)))
  }
  const up = () => {
    if (from.current === null) return
    from.current = null
    setDragging(false)
    if (at >= room() * ENOUGH) { buzz(); onDone() }
    setAt(0)
  }
  const x = busy ? room() : at
  const glide = dragging ? '' : 'transition-[translate] duration-[var(--dur-move)] ease-[var(--ease-out)] motion-reduce:transition-none'
  return (
    <div ref={track} data-no-swipe className={`relative h-14 w-full select-none overflow-hidden rounded-full bg-secondary ${disabled ? 'opacity-50' : ''}`}>
      <span aria-hidden="true" className={`absolute inset-y-0 right-full w-full rounded-full bg-accent ${glide}`} style={{ translate: `${x ? x + THUMB : 0}px` }} />
      <span aria-hidden="true" className="absolute inset-0 grid place-items-center px-12 text-base font-bold" style={{ opacity: Math.max(0, 1 - (x / room() || 0) * 2) }}>{label}</span>
      <button
        type="button"
        aria-label={label}
        aria-busy={busy || undefined}
        disabled={disabled || busy}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => { from.current = null; setDragging(false); setAt(0) }}
        onClick={(e) => { if (e.detail === 0) onDone() }}
        className={`absolute left-1 top-1 grid size-12 touch-none place-items-center rounded-full bg-accent text-accent-foreground ${dragging ? 'cursor-grabbing' : 'cursor-grab'} ${glide}`}
        style={{ translate: `${x}px` }}
      >
        {busy ? <Spinner /> : <ArrowRight size={24} weight="bold" aria-hidden="true" />}
      </button>
    </div>
  )
}
