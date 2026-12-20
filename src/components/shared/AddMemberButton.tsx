import { Plus } from '@phosphor-icons/react'
import { Link } from 'react-router'

/** The one "add" control: the same orange circle as the markr. button, at the right of the title row. Hover or keyboard focus stretches it to
 *  the left to show what it adds, over the page, so nothing beside it moves. */
export function AddMemberButton({ to, onClick, label = 'Add a member' }: { to?: string; onClick?: () => void; label?: string }) {
  // Phones: level with the page title, so it sits on one line with the notification bell.
  const cls = 'group absolute right-0 top-0 z-20 flex h-14 w-max items-center max-lg:h-11 rounded-full bg-accent text-accent-foreground shadow-lg shadow-black/40 transition-transform duration-[var(--dur-press)] hover:scale-105 motion-reduce:transition-none active:scale-[0.97]'
  const inner = (
    <>
      <span className="grid grid-cols-[0fr] transition-[grid-template-columns] duration-[var(--dur-fast)] ease-[var(--ease)] group-hover:grid-cols-[1fr] group-focus-visible:grid-cols-[1fr] motion-reduce:transition-none">
        <span className="overflow-hidden whitespace-nowrap text-sm font-bold"><span className="pl-4">{label}</span></span>
      </span>
      <span className="grid size-14 shrink-0 place-items-center max-lg:size-11">
        <Plus size={26} weight="bold" aria-hidden="true" />
      </span>
    </>
  )
  return (
    <span className="relative size-14 shrink-0 max-lg:-mt-1! max-lg:size-11 max-lg:self-start">
      {onClick ? <button type="button" onClick={onClick} aria-label={label} className={cls}>{inner}</button> : <Link to={to ?? ''} aria-label={label} className={cls}>{inner}</Link>}
    </span>
  )
}
