import { Plus } from '@phosphor-icons/react'
import { Link } from 'react-router'

/** The one "add someone" control, the same on every home page: an orange round + at the right of the title row.
 *  Opens the invitation form; staff only make the link and the person fills in their own details on it. */
export function AddMemberButton({ to, label = 'Add a member' }: { to: string; label?: string }) {
  return (
    <Link to={to} aria-label={label} title={label} className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
      <Plus size={24} weight="bold" aria-hidden="true" />
    </Link>
  )
}
