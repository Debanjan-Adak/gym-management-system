import { CaretRight } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Figure } from './Figure'

/** The top of a person's profile: one pastel tile with the photo, name and status tag, the plan name, the one figure
 *  that matters (days left, or a word when there is no count), and the page's one action. `menu` is the "..." button. */
export function ProfileHero({ photo, name, tag, plan, days, word, menu, children }: {
  photo: ReactNode
  name: string
  tag?: ReactNode
  plan?: string | null
  /** Days left on a running plan. Without it, `word` takes the figure's place. */
  days?: number | null
  word?: string
  menu?: ReactNode
  /** The one primary action. */
  children?: ReactNode
}) {
  return (
    <section aria-label="Profile" className="tile flex flex-col rounded-[var(--radius-lg)] bg-[var(--ref-lilac)] p-4 text-[var(--occ-fg)] lg:p-6">
      <div className="flex items-start gap-4">
        {photo}
        <div className="min-w-0 flex-1">
          <h1 className="break-words font-heading text-2xl font-black leading-tight">{name}</h1>
          {tag && <div className="mt-2">{tag}</div>}
        </div>
        {menu && <div className="-mr-2 -mt-2 [&_button:hover]:bg-black/10 [&_button:hover]:text-[var(--occ-fg)] [&_button]:text-[var(--occ-fg)]">{menu}</div>}
      </div>
      {plan && <p className="mt-6 text-base font-extrabold">{plan}</p>}
      {days != null && days > 0 ? (
        <Figure dotUnit value={String(days)} unit={days === 1 ? 'day left' : 'days left'} />
      ) : word ? (
        <div className="mt-auto flex items-end pt-4">
          <p className="text-4xl font-black leading-none">{word}</p>
        </div>
      ) : null}
      {children && <div className="mt-6">{children}</div>}
    </section>
  )
}

/** A quiet group: its title sits outside, above one card of rows. */
export function ProfileGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="mt-6">
      <h2 className="mb-2 text-lg font-extrabold">{title}</h2>
      <div className="flex flex-col gap-2 rounded-[var(--radius-lg)] border bg-card p-4">{children}</div>
    </section>
  )
}

/** One fact in a group: label on the left, value on the right. Pass `onClick` to change it or `to` to open its page. */
export function FactRow({ label, children, onClick, to }: { label: string; children: ReactNode; onClick?: () => void; to?: string }) {
  const body = (
    <>
      <span className="shrink-0 text-base text-muted-foreground">{label}</span>
      <span className="flex min-w-0 items-center gap-2 text-right text-base font-semibold [overflow-wrap:anywhere]">
        {children}
        {to && <CaretRight size={18} weight="bold" aria-hidden="true" className="shrink-0 text-[var(--text-faint)]" />}
      </span>
    </>
  )
  const tap = '-mx-2 flex min-h-11 items-center justify-between gap-4 rounded-md px-2 text-left hover:bg-foreground/10 active:bg-foreground/10'
  if (to) return <Link to={to} className={tap}>{body}</Link>
  return onClick ? <button type="button" onClick={onClick} className={tap}>{body}</button> : <div className="flex min-h-11 items-center justify-between gap-4">{body}</div>
}
