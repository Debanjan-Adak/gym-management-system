import { ArrowLeft, X } from '@phosphor-icons/react'
import { useEffect, useRef, type ReactNode, type TouchEvent } from 'react'
import { createPortal } from 'react-dom'
import { useBackLayer } from '@/lib/backStack'
import { touchFirst } from '@/lib/focusField'
import { usePresence } from '@/lib/usePresence'

// Sheets (and nested ones) are portalled to <body>, outside #root. While any is open the page behind is inert, so Tab
// and screen readers cannot leave the sheet. A count keeps it inert until the last open sheet closes.
let openSheets = 0
// Open dialogs, oldest first. Only the last one takes Escape; the ones under it are inert.
const stack: HTMLElement[] = []
const onlyTopActive = () => stack.forEach((d, i) => { d.inert = i < stack.length - 1 })
const setBehindInert = (on: boolean) => {
  const root = document.getElementById('root')
  if (root) root.inert = on
  // With a mouse, the page behind does not scroll under the wheel (its scrollbar's room is already kept, in index.css).
  if (window.matchMedia?.('(pointer: fine)').matches) document.documentElement.style.overflow = on ? 'hidden' : ''
}

/** A details panel: slides up from the bottom on phones, a centred card on PC (the .sheet styles in index.css).
 *  Escape, the scrim and the close button close it; focus goes to the close button and back to where it came from.
 *  size="page" fills the phone and comes in from the side, with a back arrow, for a task of several steps; a window on PC.
 *  size="panel" is a tall panel on the right (PC), below the other sheets so they, and row menus, open over it. */
export function Sheet({ open, onClose, title, children, footer, size = 'md', actions, onBack, wrapTitle, still }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; size?: 'md' | 'lg' | 'xl' | 'panel' | 'page'; actions?: ReactNode; /** Shows a back arrow before the title: a step inside this window, back to its first view. */ onBack?: () => void; /** The title is a question to be read in full: it wraps instead of being cut. */ wrapTitle?: boolean; /** A panel that was open on arrival: shown at rest, with no slide. */ still?: boolean }) {
  const close = useRef<HTMLButtonElement>(null)
  const backButton = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const panel = size === 'panel'
  const page = size === 'page'
  // Stays mounted while it slides out (shorter than the way in); inert meanwhile.
  const { mounted, closing } = usePresence(open, '--dur-sheet-out')
  // The latest onClose lives in a ref so a parent re-render (every keystroke in a form) never re-runs the effect below,
  // which would pull focus back to the close button.
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useBackLayer(open, onBack ?? onClose)
  useEffect(() => {
    if (!open) return
    const back = document.activeElement as HTMLElement | null
    const self = dialog.current!
    openSheets++
    setBehindInert(true)
    stack.push(self)
    onlyTopActive()
    // Focus the close button only when nothing inside the sheet has taken focus yet.
    ;(close.current?.offsetParent ? close.current : backButton.current)?.focus()
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || stack[stack.length - 1] !== self) return
      // An open menu, list or calendar takes this Escape first.
      if (e.defaultPrevented || (panel && document.querySelector('[role=menu]:not([inert]), [role=listbox]:not([inert])'))) return
      onCloseRef.current()
    }
    document.addEventListener('keydown', esc)
    // On a phone the keyboard covers the lower half: after a field takes focus, scroll it into the visible part of the sheet.
    const lift = (e: FocusEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('.sheet') && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.matches('[type=search]')) setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300)
    }
    document.addEventListener('focusin', lift)
    // The buttons stay stuck at the foot of the window (kit.css), so an error that appears under them is scrolled into view.
    const errors = new MutationObserver((changes) => {
      for (const n of changes.flatMap((c) => [...c.addedNodes])) if (n instanceof HTMLElement && n.matches('[role=alert]')) n.scrollIntoView({ block: 'nearest' })
    })
    errors.observe(self, { childList: true, subtree: true })
    return () => { openSheets--; if (openSheets === 0) setBehindInert(false); stack.splice(stack.indexOf(self), 1); onlyTopActive(); document.removeEventListener('keydown', esc); document.removeEventListener('focusin', lift); errors.disconnect(); if (!(touchFirst() && back?.matches('input, textarea'))) back?.focus?.() }
  }, [open, panel])
  // iPhones lay the keyboard over the page instead of shrinking it, which hides the lower half of a sheet: keep the sheet in the part still seen.
  useEffect(() => {
    const vv = window.visualViewport
    if (!open || panel || !vv) return
    const fit = () => {
      const el = dialog.current
      if (!el) return
      const covered = innerHeight - vv.height - vv.offsetTop
      const on = innerWidth < 1024 && vv.scale < 1.05 && innerHeight - vv.height > 120
      el.style.bottom = on ? `${Math.max(0, covered)}px` : ''
      el.style.maxHeight = on ? `${vv.height}px` : ''
      if (page) el.style.top = on ? `${vv.offsetTop}px` : ''
    }
    fit()
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit) }
  }, [open, panel, page])
  // On a phone the top of the sheet can be dragged down to close it. `translate`, so it adds to the slide animation.
  const drag = useRef<{ y: number; t: number } | null>(null)
  const drop = (e: TouchEvent) => {
    const from = drag.current
    const el = dialog.current
    drag.current = null
    if (!from || !el) return
    const dy = e.changedTouches[0].clientY - from.y
    const back = () => { el.style.transition = 'translate var(--dur-move) var(--ease-out)'; el.style.translate = '' }
    if (dy > 120 || (dy > 24 && dy / (e.timeStamp - from.t) > 0.5)) {
      onClose()
      // Still here (it asked about unsaved changes first): put it back.
      setTimeout(() => { if (el.isConnected && !el.dataset.closing) back() }, 60)
    } else back()
  }
  const grip = panel || page ? {} : {
    onTouchStart: (e: TouchEvent) => { drag.current = innerWidth < 1024 && !(e.target as Element).closest('button, a') && e.touches.length === 1 ? { y: e.touches[0].clientY, t: e.timeStamp } : null },
    onTouchMove: (e: TouchEvent) => {
      if (!drag.current || !dialog.current) return
      dialog.current.style.transition = 'none'
      dialog.current.style.translate = `0 ${Math.max(0, e.touches[0].clientY - drag.current.y)}px`
    },
    onTouchEnd: drop,
    onTouchCancel: drop,
  }
  if (!mounted) return null
  // React passes events from here on to whatever opened the window. A press in it must never also press the card or row, or send the form, behind it.
  return createPortal(
    <div className="contents" onClick={(e) => e.stopPropagation()} onSubmit={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation() }}>
      <div aria-hidden="true" onClick={onClose} data-closing={closing || undefined} className={`sheet-scrim fixed inset-0 ${panel ? 'sheet-panel z-[45]' : 'z-[60]'} bg-black/60`} data-still={still || undefined} />
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-closing={closing || undefined}
        data-still={still || undefined}
        inert={closing}
        className={panel ? 'sheet sheet-panel fixed inset-y-0 right-0 z-[46] flex w-full max-w-[min(64rem,calc(100%-4rem))] flex-col overflow-hidden rounded-l-[var(--radius-lg)] border-l bg-background' : `sheet fixed inset-x-0 bottom-0 z-[61] flex flex-col overflow-hidden bg-background ${page ? 'sheet-page max-lg:top-0 max-lg:pt-[env(safe-area-inset-top)] lg:max-h-[88dvh] lg:border' : 'max-h-[88dvh] rounded-t-[var(--radius-lg)] border border-b-0'} lg:inset-x-auto lg:bottom-auto lg:left-1/2 lg:top-1/2 lg:w-full ${size === 'xl' ? 'lg:max-w-5xl' : size === 'lg' || page ? 'lg:max-w-2xl' : 'lg:max-w-md'} lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[var(--radius-lg)] lg:border-b`}
      >
        <div {...grip} className={`relative flex items-center gap-3 border-b px-4 py-3 ${panel || page ? '' : 'max-lg:touch-none max-lg:pt-4'}`}>
          {!panel && !page && <span aria-hidden="true" className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-foreground/30 lg:hidden" />}
          {(onBack || page) && <button ref={backButton} type="button" onClick={onBack ?? onClose} aria-label="Back" className={`-ml-2 grid ${onBack ? '' : 'lg:hidden'} size-12 shrink-0 place-items-center rounded-full`}><ArrowLeft size={20} weight="bold" aria-hidden="true" /></button>}
          <h2 className={`min-w-0 flex-1 break-words text-xl font-black leading-6 ${wrapTitle ? '' : 'line-clamp-3'}`}>{title}</h2>
          {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
          <button ref={close} type="button" onClick={onClose} aria-label="Close" className={`grid size-12 shrink-0 place-items-center rounded-full ${page && !onBack ? 'max-lg:hidden' : ''}`}>
            <X size={20} weight="bold" aria-hidden="true" />
          </button>
        </div>
        <div className="sheet-body flex-1 overflow-y-auto overscroll-contain p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] [&_.sheet-row]:ml-auto [&_.sheet-row]:justify-end">{children}</div>
        {footer && <div className="flex flex-col-reverse gap-2 border-t px-4 py-3 sm:flex-row sm:justify-end [&>*]:max-sm:!w-full">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
