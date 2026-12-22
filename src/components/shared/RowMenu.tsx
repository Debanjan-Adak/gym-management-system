import { DotsThree } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { usePresence } from '@/lib/usePresence'

/** The "..." button at the end of a row. Its items are the rare or risky actions.
 *  The menu is drawn in a portal with fixed position: list rows use content-visibility, which clips anything that
 *  overflows them, so an absolutely positioned menu inside a row would open invisibly. It flips up near the bottom. */
export function RowMenu({ label, note, children }: { label: string; note?: string; children: (close: () => void) => ReactNode }) {
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const close = () => setPos(null)
  // The menu stays drawn where it was while it fades out.
  const shown = useRef(pos)
  if (pos) shown.current = pos
  const { mounted, closing } = usePresence(!!pos, '--dur-menu-out')
  // Anchored to the button: below it, or above it when there is not enough room below.
  const place = () => {
    const r = button.current?.getBoundingClientRect()
    if (!r) return null
    const right = window.innerWidth - r.right
    return window.innerHeight - r.bottom < 200 ? { bottom: window.innerHeight - r.top + 4, right } : { top: r.bottom + 4, right }
  }
  const toggle = () => (pos ? close() : setPos(place()))
  useEffect(() => {
    if (!pos) return
    menu.current?.querySelector<HTMLElement>('[role=menuitem]:not([disabled])')?.focus({ preventScroll: true })
    // Follow the button when the page scrolls, instead of closing (a phone may still be settling after a swipe).
    const follow = () => setPos(place())
    const away = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) close() }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); button.current?.focus() } }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc, true) // before a window under it hears the same Escape
    window.addEventListener('scroll', follow, true)
    window.addEventListener('resize', follow)
    return () => {
      document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc, true)
      window.removeEventListener('scroll', follow, true); window.removeEventListener('resize', follow)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!pos])
  return (
    <>
      <button ref={button} type="button" aria-label={label} aria-haspopup="menu" aria-expanded={!!pos} onClick={toggle} className="grid size-12 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground">
        <DotsThree size={24} weight="bold" aria-hidden="true" />
      </button>
      {mounted && shown.current && createPortal(
        <div ref={menu} role="menu" aria-label={label} data-closing={closing || undefined} inert={closing} style={{ ...shown.current, transformOrigin: shown.current.bottom !== undefined ? 'bottom right' : 'top right' }} className="menu-in fixed z-[80] min-w-56 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-card p-1 shadow-[0_8px_24px_rgb(0_0_0/0.5)]">
          {note && <p className="px-3 py-2 text-xs text-muted-foreground">{note}</p>}
          {children(close)}
        </div>,
        document.body,
      )}
    </>
  )
}


export function MenuItem({ onClick, danger, disabled, children }: { onClick: () => void; danger?: boolean; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" role="menuitem" disabled={disabled} onClick={onClick} className={`flex h-12 w-full items-center rounded-[calc(var(--radius-lg)-0.25rem)] px-3 text-left text-base font-medium hover:bg-foreground/10 disabled:opacity-50 ${danger ? 'text-[var(--danger)]' : ''}`}>
      {children}
    </button>
  )
}
