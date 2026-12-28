import { useEffect, useRef, type ReactNode } from 'react'
import { Sheet } from './Sheet'
import { btn } from './styles'

/** The one in-page "are you sure?" window. Cancel is focused first; the confirm button is last and named for the action. */
export function ConfirmSheet({ open, title, body, confirmLabel, danger, pending, onConfirm, onClose }: {
  open: boolean; title: string; body?: ReactNode; confirmLabel: string; danger?: boolean; pending?: boolean
  onConfirm: () => void; onClose: () => void
}) {
  const cancel = useRef<HTMLButtonElement>(null)
  // Sheet focuses its close button on open; move focus to Cancel right after.
  useEffect(() => {
    if (open) { const t = setTimeout(() => cancel.current?.focus(), 0); return () => clearTimeout(t) }
  }, [open])
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      wrapTitle
      footer={
        <>
          <button ref={cancel} type="button" onClick={onClose} className={btn('secondary', 'lg')}>Cancel</button>
          <button type="button" onClick={onConfirm} disabled={pending} aria-busy={pending} className={btn(danger ? 'dangerSolid' : 'primary', 'lg')}>{confirmLabel}</button>
        </>
      }
    >
      {body && <p className="text-base">{body}</p>}
    </Sheet>
  )
}
