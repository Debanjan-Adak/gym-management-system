import { CaretRight, type Icon } from '@phosphor-icons/react'
import { Link } from 'react-router'

/** A menu row: leading icon, label, and a chevron. One icon size and weight everywhere. */
export function RowLink({ to, label, Icon }: { to: string; label: string; Icon: Icon }) {
  return (
    <Link to={to} className="flex min-h-14 items-center gap-3 rounded-[var(--radius-lg)] border bg-card px-4 font-semibold">
      <Icon size={22} className="shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="flex-1">{label}</span>
      <CaretRight size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  )
}
