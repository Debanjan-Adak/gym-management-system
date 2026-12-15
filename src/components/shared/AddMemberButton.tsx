import { Plus } from '@phosphor-icons/react'
import { Link } from 'react-router'

/** The one "add" control: an orange round + at the right of the title row. Hover or keyboard focus stretches it to
 *  the left to show what it adds, over the page, so nothing beside it moves. */
export function AddMemberButton({ to, label = 'Add a member' }: { to: string; label?: string }) {
  return (
    <span className="relative size-12 shrink-0">
      <Link to={to} aria-label={label} className="group absolute right-0 top-0 z-20 flex h-12 w-max items-center rounded-full bg-accent text-accent-foreground">
        <span className="grid grid-cols-[0fr] transition-[grid-template-columns] duration-200 ease-[var(--ease)] group-hover:grid-cols-[1fr] group-focus-visible:grid-cols-[1fr] motion-reduce:transition-none">
          <span className="overflow-hidden whitespace-nowrap text-sm font-bold"><span className="pl-5">{label}</span></span>
        </span>
        <span className="grid size-12 shrink-0 place-items-center">
          <Plus size={24} weight="bold" aria-hidden="true" />
        </span>
      </Link>
    </span>
  )
}
