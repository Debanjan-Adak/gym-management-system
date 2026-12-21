import { SignIn, SignOut, X } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { calm, cssMs } from '@/lib/motion'
import { useToasts, type Toast } from '@/lib/toast'

const FILL: Record<Toast['tone'], string> = { in: 'var(--success)', out: 'var(--tile-sand)', info: 'var(--tile-paper)' }

function ToastItem({ toast }: { toast: Toast }) {
  const dismiss = useToasts((s) => s.dismiss)

  // Leaving plays first (shorter than the way in), then the toast is removed.
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    if (toast.sticky) return
    const id = setTimeout(() => setLeaving(true), 6000)
    return () => clearTimeout(id)
  }, [toast.sticky])
  useEffect(() => {
    if (!leaving) return
    const id = setTimeout(() => dismiss(toast.id), calm() ? 0 : cssMs('--dur-toast-out'))
    return () => clearTimeout(id)
  }, [leaving, dismiss, toast.id])

  const Icon = toast.tone === 'out' ? SignOut : SignIn

  return (
    <div
      role="status"
      data-closing={leaving || undefined}
      className="toast-in pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-[var(--radius-lg)] p-3 text-[var(--occ-fg)]"
      style={{ backgroundColor: FILL[toast.tone] }}
    >
      {toast.tone !== 'info' && (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-black/10">
          <Icon size={22} weight="bold" aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="font-heading text-lg font-black leading-tight">{toast.title}</p>
        {toast.body && <p className="text-sm">{toast.body}</p>}
      </div>
      {toast.action && (
        <button type="button" onClick={toast.action.run} className="inline-flex h-12 shrink-0 items-center rounded-full bg-black/15 px-4 text-base font-bold">
          {toast.action.label}
        </button>
      )}
      <button type="button" onClick={() => setLeaving(true)} aria-label="Dismiss" className="flex size-12 shrink-0 items-center justify-center rounded-full transition-colors duration-[var(--dur-press)] hover:bg-black/10">
        <X size={18} weight="bold" aria-hidden="true" />
      </button>
    </div>
  )
}

/** Pop-up messages pinned to the top of the screen, below the phone's status bar. Mounted once, at the app root. */
export function ToastHost() {
  const toasts = useToasts((s) => s.toasts)
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex flex-col items-center gap-2 px-4 pt-[max(env(safe-area-inset-top),0.75rem)]">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  )
}
