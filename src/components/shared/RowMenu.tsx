import { DotsThree } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useBackLayer } from '@/lib/backStack'
import { buzz } from '@/lib/motion'
import { stepIndex } from '@/lib/roving'
import { usePresence } from '@/lib/usePresence'
import { swallowClick, typeAhead } from './menuKeys'

const HOLD_MS = 450

/** The "..." button at the end of a row. Its items are the rare or risky actions.
 *  The menu is drawn in a portal with fixed position: list rows use content-visibility, which clips anything that
 *  overflows them, so an absolutely positioned menu inside a row would open invisibly. It flips up near the bottom.
 *  Pressing and holding the row on a phone, or right-clicking it on a PC, opens the same menu where the finger or pointer is. */
export function RowMenu({ label, note, children }: { label: string; note?: string; children: (close: () => void) => ReactNode }) {
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  // Focus that was in the menu goes back to its button, not to the top of the page.
  const close = () => {
    if (menu.current?.contains(document.activeElement)) button.current?.focus({ preventScroll: true })
    setPos(null)
  }
  const keys = (e: ReactKeyboardEvent) => {
    if (e.key === 'Tab') { e.preventDefault(); close(); return }
    const items = [...menu.current!.querySelectorAll<HTMLElement>('[role=menuitem]:not([disabled])')]
    const at = items.indexOf(document.activeElement as HTMLElement)
    const to = stepIndex(e.key, at, items.length, ['ArrowUp', 'ArrowDown', 'Home', 'End']) ?? typeAhead(e, items.map((i) => i.textContent ?? ''), at)
    if (to === null) return
    e.preventDefault()
    items[to].focus()
  }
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
  const toggle = () => { atPoint.current = false; if (pos) close(); else setPos(place()) }
  const atPoint = useRef(false)
  useBackLayer(!!pos, close)
  useEffect(() => {
    const row = button.current?.closest<HTMLElement>('li, tr')
    if (!row) return
    row.dataset.hold = ''
    const openAt = (x: number, y: number) => {
      atPoint.current = true
      const right = Math.max(8, window.innerWidth - x - 224) // the menu's own width, kept on screen
      setPos(window.innerHeight - y < 260 ? { bottom: window.innerHeight - y, right } : { top: y, right })
    }
    const typing = (e: Event) => !!(e.target as Element).closest('input, textarea, select, [contenteditable]')
    let timer = 0
    let from: { x: number; y: number } | null = null
    let held = false
    const stop = () => { clearTimeout(timer); from = null; delete row.dataset.holding }
    const down = (e: TouchEvent) => {
      stop()
      held = false
      if (e.touches.length !== 1 || typing(e)) return
      const at = { x: e.touches[0].clientX, y: e.touches[0].clientY }
      from = at
      row.dataset.holding = ''
      timer = window.setTimeout(() => { held = true; stop(); buzz(); openAt(at.x, at.y) }, HOLD_MS)
    }
    const move = (e: TouchEvent) => { if (from && Math.hypot(e.touches[0].clientX - from.x, e.touches[0].clientY - from.y) > 10) stop() }
    // Letting go after a hold must not also press what was under the finger.
    const up = (e: TouchEvent) => { stop(); if (held && e.cancelable) e.preventDefault() }
    // Right click, and the browser's own long-press menu on Android.
    const menuKey = (e: MouseEvent) => {
      if (typing(e)) return
      e.preventDefault()
      if (held) return
      stop()
      if (e.clientX || e.clientY) openAt(e.clientX, e.clientY)
      else { atPoint.current = false; setPos(place()) } // the keyboard's menu key has no pointer
    }
    row.addEventListener('touchstart', down, { passive: true })
    row.addEventListener('touchmove', move, { passive: true })
    row.addEventListener('touchend', up)
    row.addEventListener('touchcancel', stop)
    row.addEventListener('contextmenu', menuKey)
    return () => {
      stop()
      delete row.dataset.hold
      row.removeEventListener('touchstart', down); row.removeEventListener('touchmove', move); row.removeEventListener('touchend', up)
      row.removeEventListener('touchcancel', stop); row.removeEventListener('contextmenu', menuKey)
    }
  }, [])
  useEffect(() => {
    if (!pos) return
    menu.current?.querySelector<HTMLElement>('[role=menuitem]:not([disabled])')?.focus({ preventScroll: true })
    // Follow the button when the page scrolls, instead of closing (a phone may still be settling after a swipe).
    const follow = () => (atPoint.current ? close() : setPos(place()))
    const away = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) { swallowClick(e); close() } }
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
        <div ref={menu} role="menu" onKeyDown={keys} aria-label={label} data-closing={closing || undefined} inert={closing} style={{ ...shown.current, transformOrigin: shown.current.bottom !== undefined ? 'bottom right' : 'top right' }} className="menu-in fixed z-[80] min-w-56 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-card p-1 shadow-[0_8px_24px_rgb(0_0_0/0.5)]">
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
