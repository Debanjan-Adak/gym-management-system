import { CaretRight, UserPlus } from '@phosphor-icons/react'
import { Link } from 'react-router'

/** The bright "Add a member" bar at the top of the owner, trainer and front-desk home pages. Opens the invitation form:
 *  staff only make the link; the person fills in their own details on it. */
export function AddMemberButton({ to, label = 'Add a member' }: { to: string; label?: string }) {
  return (
    <Link
      to={to}
      className="mb-4 flex min-h-16 items-center gap-3 rounded-[var(--radius-lg)] bg-accent px-5 py-3 text-accent-foreground transition-[filter,transform] duration-[var(--dur)] ease-[var(--ease)] hover:brightness-110 active:scale-[0.98] motion-reduce:active:scale-100"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-black/15">
        <UserPlus size={22} weight="bold" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-black leading-tight">{label}</span>
        <span className="block text-sm font-medium opacity-80">Make an invite link. They fill in their own details.</span>
      </span>
      <CaretRight size={20} weight="bold" aria-hidden="true" className="shrink-0" />
    </Link>
  )
}
