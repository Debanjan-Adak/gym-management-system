import type { ReactNode } from 'react'

/** The one layout for a page with a preview: the work on the left, a 26rem preview on the right that stays in view
 *  while the page scrolls (PC). Phones: the work first, the preview under it, or above it with `previewFirst`,
 *  or not at all with `hidePreviewOnPhone` (a long form that would otherwise need more scrolling).
 *  Every preview in the owner area (plan, equipment, ...) sits in this same slot, so it is always in the same place. */
export function PreviewLayout({ children, preview, label, previewFirst = false, hidePreviewOnPhone = false }: { children: ReactNode; preview: ReactNode; label: string; previewFirst?: boolean; hidePreviewOnPhone?: boolean }) {
  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start lg:gap-8">
      <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-1">{children}</div>
      <aside aria-label={label} className={`min-w-0 lg:sticky lg:top-4 lg:col-start-2 lg:row-start-1 ${previewFirst ? 'max-lg:order-first' : ''} ${hidePreviewOnPhone ? 'max-lg:hidden' : ''}`}>{preview}</aside>
    </div>
  )
}

/** The frame every preview shares: a bordered card, photo or header on top, content under it. */
export function PreviewCard({ children }: { children: ReactNode }) {
  return <div className="overflow-hidden rounded-[var(--radius-lg)] border bg-card">{children}</div>
}
