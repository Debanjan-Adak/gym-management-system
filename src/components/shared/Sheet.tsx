import { X } from '@phosphor-icons/react'
import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { usePresence } from '@/lib/usePresence'

// Sheets (and nested ones) are portalled to <body>, outside #root. While any is open the page behind is inert, so Tab
// and screen readers cannot leave the sheet. A count keeps it inert until the last open sheet closes.
let openSheets = 0
const setBehindInert = (on: boolean) => {
  const root = document.getElementById('root')
  if (root) root.inert = on
}

/** A details panel: slides up from the bottom on phones, a centred card on PC (the .sheet styles in index.css).
 *  Escape, the scrim and the close button close it; focus goes to the close button and back to where it came from. */
export function Sheet({ open, onClose, title, children, footer, size = 'md', actions }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; size?: 'md' | 'lg' | 'xl'; actions?: ReactNode }) {
  const close = useRef<HTMLButtonElement>(null)
  // Stays mounted while it slides out (shorter than the way in); inert meanwhile.
  const { mounted, closing } = usePresence(open, '--dur-sheet-out')
  // The latest onClose lives in a ref so a parent re-render (every keystroke in a form) never re-runs the effect below,
  // which would pull focus back to the close button.
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    if (!open) return
    const back = document.activeElement as HTMLElement | null
    openSheets++
    setBehindInert(true)
    // Focus the close button only when nothing inside the sheet has taken focus yet.
    close.current?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current() }
    document.addEventListener('keydown', esc)
    // On a phone the keyboard covers the lower half: after a field takes focus, scroll it into the visible part of the sheet.
    const lift = (e: FocusEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('.sheet') && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300)
    }
    document.addEventListener('focusin', lift)
    return () => { openSheets--; if (openSheets === 0) setBehindInert(false); document.removeEventListener('keydown', esc); document.removeEventListener('focusin', lift); back?.focus?.() }
  }, [open])
  if (!mounted) return null
  return createPortal(
    <>
      <div aria-hidden="true" onClick={onClose} data-closing={closing || undefined} className="sheet-scrim fixed inset-0 z-[60] bg-black/60" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-closing={closing || undefined}
        inert={closing}
        className={`sheet fixed inset-x-0 bottom-0 z-[61] flex max-h-[88dvh] flex-col overflow-hidden rounded-t-[var(--radius-lg)] border border-b-0 bg-background lg:inset-x-auto lg:bottom-auto lg:left-1/2 lg:top-1/2 lg:w-full ${size === 'xl' ? 'lg:max-w-5xl' : size === 'lg' ? 'lg:max-w-2xl' : 'lg:max-w-md'} lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[var(--radius-lg)] lg:border-b`}
      >
        <div className="flex items-center gap-3 border-b px-4 py-3">
          <h2 className="min-w-0 flex-1 truncate text-xl font-black">{title}</h2>
          {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
          <button ref={close} type="button" onClick={onClose} aria-label="Close" className="grid size-12 shrink-0 place-items-center rounded-full">
            <X size={20} weight="bold" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] [&_.sheet-row]:ml-auto [&_.sheet-row]:justify-end">{children}</div>
        {footer && <div className="flex flex-col-reverse gap-2 border-t px-4 py-3 sm:flex-row sm:justify-end [&>*]:max-sm:!w-full">{footer}</div>}
      </div>
    </>,
    document.body,
  )
}
