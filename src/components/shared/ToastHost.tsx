import { SignIn, SignOut, Warning, X } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { calm, cssMs } from '@/lib/motion'
import { TickMark } from './TickMark'
import './inputs'
import './tooltip'
import { useToasts, type Toast } from '@/lib/toast'

const FILL: Record<Toast['tone'], string> = { in: 'var(--occ-low-bg)', out: 'var(--tile-sand)', info: 'var(--tile-paper)', done: 'var(--tile-paper)', bad: 'var(--tile-paper)' }
/** Paper is near-black in the light theme, so its text has to turn with it. */
const INK = (tone: Toast['tone']) => (FILL[tone] === 'var(--tile-paper)' ? 'var(--tile-paper-fg)' : 'var(--occ-fg)')
/** Flicked this far, it goes. */
const FLICK_PX = 40

function ToastIcon({ tone }: { tone: Toast['tone'] }) {
  if (tone === 'info') return null
  if (tone === 'done') return <TickMark className="size-7" />
  const Icon = tone === 'bad' ? Warning : tone === 'out' ? SignOut : SignIn
  return <Icon size={28} weight="fill" className="shrink-0" aria-hidden="true" />
}

function ToastItem({ toast }: { toast: Toast }) {
  const dismiss = useToasts((s) => s.dismiss)

  // Leaving plays first (shorter than the way in), then the toast is removed.
  const [leaving, setLeaving] = useState(false)
  // It waits while someone points at it, holds it or has a button in it focused.
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (toast.sticky || held) return
    const id = setTimeout(() => setLeaving(true), 6000)
    return () => clearTimeout(id)
  }, [toast.sticky, held])
  useEffect(() => {
    if (!leaving) return
    const id = setTimeout(() => dismiss(toast.id), calm() ? 0 : cssMs('--dur-toast-out'))
    return () => clearTimeout(id)
  }, [leaving, dismiss, toast.id])

  // A finger flicks it away: up, or to either side. It follows the finger and springs back when let go early.
  const from = useRef<{ x: number; y: number } | null>(null)
  const [by, setBy] = useState<{ x: number; y: number } | null>(null)
  const move = (e: PointerEvent) => {
    if (from.current) setBy({ x: e.clientX - from.current.x, y: Math.min(0, e.clientY - from.current.y) })
  }
  const drop = () => {
    if (by && (Math.abs(by.x) > FLICK_PX || by.y < -FLICK_PX)) setLeaving(true)
    else setBy(null)
    from.current = null
    setHeld(false)
  }

  return (
    <div
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => { if (!from.current) setHeld(false) }}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' || (e.target as Element).closest('button')) return
        from.current = { x: e.clientX, y: e.clientY }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={move}
      onPointerUp={drop}
      onPointerCancel={drop}
      className={`pointer-events-auto w-full max-w-md touch-none ${by ? '' : 'transition-[translate] duration-[var(--dur-move)] ease-[var(--ease-out)] motion-reduce:transition-none'}`}
      style={{ translate: by ? `${by.x}px ${by.y}px` : undefined }}
    >
      <div
        role={toast.tone === 'bad' ? 'alert' : undefined}
        data-closing={leaving || undefined}
        className="toast-in flex items-center gap-3 rounded-[var(--radius-lg)] p-3 pl-4"
        style={{ backgroundColor: FILL[toast.tone], color: INK(toast.tone) }}
      >
        <ToastIcon tone={toast.tone} />
        <div className="min-w-0 flex-1">
          <p className="font-heading text-lg font-black leading-tight">{toast.title}</p>
          {toast.body && <p className="text-base">{toast.body}</p>}
        </div>
        {toast.action && (
          <button type="button" onClick={() => { toast.action!.run(); if (!toast.sticky) setLeaving(true) }} className="inline-flex h-12 shrink-0 items-center rounded-full bg-current/15 px-4 text-base font-bold">
            {toast.action.label}
          </button>
        )}
        <button type="button" onClick={() => setLeaving(true)} aria-label="Dismiss" className="flex size-12 shrink-0 items-center justify-center rounded-full transition-colors duration-[var(--dur-press)] hover:bg-current/10">
          <X size={18} weight="bold" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

/** Pop-up messages pinned to the top of the screen, below the phone's status bar. Mounted once, at the app root. */
export function ToastHost() {
  const toasts = useToasts((s) => s.toasts)
  return (
    // Always there, so a screen reader is already listening when a message arrives.
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex flex-col items-center gap-2 px-4 pt-[calc(max(env(safe-area-inset-top),0.75rem)+var(--offline-h))]">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  )
}
