import { CaretRight, type Icon } from '@phosphor-icons/react'
import { Link } from 'react-router'

/** A menu row: leading icon, label, and a chevron. One icon size and weight everywhere.
 *  `tone`: a colour token for the icon chip, so rows of one group share a colour (More menus). */
export function RowLink({ to, label, Icon, tone, hint }: { to: string; label: string; Icon: Icon; tone?: string; hint?: string }) {
  return (
    <Link to={to} className="flex min-h-14 items-center gap-3 rounded-[var(--radius-lg)] border bg-card px-4 font-semibold transition-colors duration-[var(--dur-fast)] hover:bg-foreground/5 active:bg-foreground/10">
      {tone ? (
        <span className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--occ-fg)]" style={{ backgroundColor: `var(${tone})` }}>
          <Icon size={20} weight="regular" aria-hidden="true" />
        </span>
      ) : (
        <Icon size={22} weight="regular" className="shrink-0 text-muted-foreground" aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1 py-2">
        {label}
        {hint && <span className="block text-sm font-normal text-muted-foreground">{hint}</span>}
      </span>
      <CaretRight size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  )
}
