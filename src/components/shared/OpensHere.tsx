import { useEffect, useRef, type ReactNode } from 'react'
import { focusField } from '@/lib/focusField'
import { Sheet } from './Sheet'

/** A form that opens on "+ Add". Give it a title and onClose and it opens as a window over a dimmed page (the same
 *  window as every other panel); the form's own card border is dropped inside it. Without them it opens in place:
 *  it scrolls into view and the first visible field gets the cursor (not on a phone, where that opens the keyboard). */
export function OpensHere({ children, title, onClose }: { children: ReactNode; title?: string; onClose?: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!title) el.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    const fields = el.querySelectorAll<HTMLElement>('input, select, textarea, button[aria-haspopup]')
    focusField(Array.from(fields).find((f) => f.getAttribute('aria-hidden') !== 'true' && f.tabIndex !== -1 && f.offsetParent !== null && !f.closest('[data-no-autofocus]')))
  }, [title])
  if (title && onClose) {
    return (
      <Sheet open onClose={onClose} title={title}>
        <div ref={ref} className="[&>div]:!m-0 [&>div]:!border-0 [&>div]:!bg-transparent [&>div]:!p-0 [&>form]:!m-0 [&>form]:!border-0 [&>form]:!bg-transparent [&>form]:!p-0">{children}</div>
      </Sheet>
    )
  }
  return <div ref={ref} className="scroll-mt-24">{children}</div>
}
