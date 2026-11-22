import { useEffect, useRef, type ReactNode } from 'react'

/** Wrap a form that opens on tap: it scrolls into view and the first visible field gets the cursor. */
export function OpensHere({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    const fields = el.querySelectorAll<HTMLElement>('input, select, textarea, button[aria-haspopup]')
    Array.from(fields).find((f) => f.getAttribute('aria-hidden') !== 'true' && f.tabIndex !== -1 && f.offsetParent !== null)?.focus({ preventScroll: true })
  }, [])
  return <div ref={ref} className="scroll-mt-24">{children}</div>
}
