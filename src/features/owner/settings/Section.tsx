import { useEffect, useRef, type ReactNode } from 'react'
import { CaretDown, type Icon } from '@phosphor-icons/react'
import { calm, cssMs } from '@/lib/motion'

/** One settings section: a row that says its current value and opens in place. The fields stay mounted while shut, out of Tab's reach. */
export function Section({ id, Icon, title, summary, open, onToggle, children }: {
  id: string; Icon: Icon; title: string; summary: string; open: boolean; onToggle: () => void; children: ReactNode
}) {
  const section = useRef<HTMLElement>(null)
  // A taller section shutting above can carry the one just opened off the top of the screen.
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => {
      const el = section.current
      if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start', behavior: calm() ? 'instant' : 'smooth' })
    }, cssMs('--dur-move'))
    return () => clearTimeout(t)
  }, [open])

  return (
    <section ref={section} className="kit-tone-ink kit-card scroll-mt-16 rounded-[var(--radius-lg)]">
      <h2>
        <button type="button" id={`${id}-button`} aria-expanded={open} aria-controls={`${id}-panel`} onClick={onToggle}
          className="kit-row flex min-h-[4.5rem] w-full items-center gap-4 rounded-[var(--radius-lg)] px-4 py-2 text-left">
          <Icon size={28} weight="fill" aria-hidden="true" className="shrink-0" />
          {/* On a PC the value sits across from the name, so the row uses its width. */}
          <span className="flex min-w-0 flex-1 flex-col lg:flex-row lg:items-baseline lg:justify-between lg:gap-4">
            <span id={`${id}-title`} className="text-lg font-extrabold leading-6">{title}</span>
            <span className="kit-note min-w-0 break-words text-base font-normal leading-6">{summary}</span>
          </span>
          <CaretDown size={20} weight="bold" aria-hidden="true" className={`kit-note shrink-0 transition-transform duration-[var(--dur-move)] motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      <div id={`${id}-panel`} role="region" aria-labelledby={`${id}-title`} inert={!open}
        className={`grid transition-[grid-template-rows,visibility] duration-[var(--dur-move)] ease-[var(--ease-out)] motion-reduce:transition-none ${open ? 'visible grid-rows-[1fr]' : 'invisible grid-rows-[0fr]'}`}>
        <div className="min-h-0 overflow-hidden">
          <div className="px-4 pb-4 pt-2">{children}</div>
        </div>
      </div>
    </section>
  )
}
