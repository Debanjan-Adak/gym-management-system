import { Plus } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { btn } from '@/components/shared/styles'
import { RoundButton, type RoundAction } from './RoundButton'

export type PageHeadProps = {
  title: string
  /** The + is the page's main action, so it is orange, and on a PC it carries its name. Round buttons on the right, same line as the title (add, filter, search). Two at most on a phone, none on a main tab: the layout puts its bell and the person's picture there. */
  actions?: RoundAction[]
  /** A person's picture, left of their name, on a page about that person. */
  face?: ReactNode
  /** One short fact under the title, on a page about a person. */
  note?: string
  /** Usually <Avatar name={...} path={...} />, or a Link around it. */
  avatar?: ReactNode
  /** A tab strip, on its own line under the title. */
  tabs?: ReactNode
  /** While loading, the actions are held as blank circles. The title is real. */
  loading?: boolean
}

/** The page's main action: orange, its name in full on a PC, a round + on a phone. */
function MainAction({ label, Icon, to, onClick }: RoundAction) {
  const cls = btn('primary', 'lg', 'kit-press max-lg:size-12 max-lg:px-0 max-lg:[&_svg]:size-6')
  const body = <><Icon weight="bold" aria-hidden="true" /><span className="max-lg:sr-only">{label}</span></>
  return to ? <Link to={to} onClick={onClick} className={cls}>{body}</Link> : <button type="button" onClick={onClick} className={cls}>{body}</button>
}

/**
 * The top of a page: large title left, round buttons right on the same line. A long title wraps; the buttons stay put.
 * Make it the first element of the page: the layout then keeps room for the notification bell beside it.
 *
 * @example
 * <PageHead title="Members" actions={[{ label: 'Add member', Icon: Plus, onClick: openAdd }]} />
 */
export function PageHead({ title, actions = [], face, note, avatar, tabs, loading }: PageHeadProps) {
  // One long word ("Registrations") would break in the middle beside two round buttons.
  const long = title.split(' ').some((w) => w.length > 11)
  return (
    <header className="mb-4 flex flex-col gap-4">
      <div className="flex items-start gap-3 max-lg:-mt-1">
        {face && <span className="flex min-h-12 shrink-0 items-center">{face}</span>}
        <h1 className={`flex min-h-12 min-w-0 flex-1 flex-col justify-center break-words font-extrabold leading-none ${long ? 'text-3xl lg:text-4xl' : 'text-4xl'}`}>{title}{note && <span className="mt-1 text-base font-semibold leading-6 tracking-normal text-muted-foreground">{note}</span>}</h1>
        {(actions.length > 0 || avatar) && (
          <div className="flex min-h-12 shrink-0 items-center gap-2">
            {actions.map((a) => loading
              ? <span key={a.label} aria-hidden="true" className="skeleton size-12 rounded-full" />
              : a.Icon === Plus
                ? <MainAction key={a.label} {...a} />
                : <RoundButton key={a.label} {...a} className="kit-tone-ink kit-card" />)}
            {avatar}
          </div>
        )}
      </div>
      {tabs && <div className="min-w-0">{tabs}</div>}
    </header>
  )
}
