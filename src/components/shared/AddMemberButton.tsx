import { Plus } from '@phosphor-icons/react'
import { Link } from 'react-router'

/** The one "add" control: the same circle and markr. orange as the markr. button, at the right of the title row. Hover or keyboard focus stretches it to
 *  the left to show what it adds, over the page, so nothing beside it moves. */
export function AddMemberButton({ to, label = 'Add a member' }: { to: string; label?: string }) {
  return (
    <span className="relative size-14 shrink-0">
      <Link to={to} aria-label={label} className="group absolute right-0 top-0 z-20 flex h-14 w-max items-center rounded-full bg-[var(--markr)] text-[var(--occ-fg)] shadow-lg shadow-black/40 transition-transform duration-200 hover:scale-105 active:scale-95">
        <span className="grid grid-cols-[0fr] transition-[grid-template-columns] duration-200 ease-[var(--ease)] group-hover:grid-cols-[1fr] group-focus-visible:grid-cols-[1fr] motion-reduce:transition-none">
          <span className="overflow-hidden whitespace-nowrap text-sm font-bold"><span className="pl-5">{label}</span></span>
        </span>
        <span className="grid size-14 shrink-0 place-items-center">
          <Plus size={26} weight="bold" aria-hidden="true" />
        </span>
      </Link>
    </span>
  )
}
