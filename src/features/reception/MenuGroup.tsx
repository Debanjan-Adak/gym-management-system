import { CaretRight, type Icon } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { countBadge } from '@/components/shared/styles'

export type MenuLink = { to: string; label: string; Icon: Icon; /** Things waiting there. Hidden at 0. */ count?: number }

/** One group of links on a More page: a card with its name on top and a line for each place. `tone` colours the icons. */
export function MenuGroup({ title, links, tone, className = '' }: { title: string; links: MenuLink[]; tone?: string; className?: string }) {
  return (
    <section aria-label={title} className={`kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4 pb-2 ${className}`}>
      <h2 className="text-lg font-extrabold leading-6">{title}</h2>
      <ul className="mt-2">
        {links.map((l) => (
          <li key={l.to} className="border-t border-[var(--border-strong)] first:border-t-0">
            <Link to={l.to} className="kit-row flex min-h-14 items-center gap-4 text-base font-bold">
              <l.Icon size={28} weight="fill" aria-hidden="true" className="kit-icon shrink-0" style={tone ? { color: `var(--ref-${tone})` } : undefined} />
              <span className="min-w-0 flex-1 truncate">{l.label}</span>
              {!!l.count && <span className={countBadge}>{l.count}<span className="sr-only"> waiting</span></span>}
              <CaretRight size={20} weight="bold" className="kit-note kit-chevron shrink-0" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
