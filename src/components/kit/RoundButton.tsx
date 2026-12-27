import { Plus, type Icon, type IconWeight } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { Spinner } from '@/components/ui/spinner'

export type RoundAction = {
  /** Read by screen readers. A + also slides it out beside the icon under a mouse pointer. */
  label: string
  Icon: Icon
  to?: string
  onClick?: () => void
  /** A small dot (something unread, a filter in use). Say so in `label` too. */
  badge?: boolean
  /** Bold unless a glyph reads better filled. */
  weight?: IconWeight
  /** A button only (no `to`): greyed and not tappable. */
  disabled?: boolean
  /** A spinner in place of the icon while the action runs. A button only; it is disabled meanwhile. */
  busy?: boolean
}

/** The round icon button used by Block, PageHead and RowGroup: 48px, filled. */
export function RoundButton({ label, Icon, to, onClick, badge, weight = 'bold', disabled, busy, className = '' }: RoundAction & { className?: string }) {
  const named = Icon === Plus
  const cls = `kit-round kit-press relative shrink-0 rounded-full ${named ? 'kit-named flex h-12 min-w-12 items-center justify-center' : 'grid size-12 place-items-center'} ${className}`
  const body = (
    <>
      {named && <span aria-hidden="true" className="kit-name"><span>{label}</span></span>}
      {busy ? <Spinner /> : <Icon size={24} weight={weight} aria-hidden="true" className="shrink-0" />}
      {badge && <span aria-hidden="true" className="absolute right-0 top-0 size-3 rounded-full bg-accent" />}
    </>
  )
  return to
    ? <Link to={to} aria-label={label} title={named ? undefined : label} onClick={onClick} className={cls}>{body}</Link>
    : <button type="button" aria-label={label} title={named ? undefined : label} disabled={disabled || busy} onClick={onClick} className={`${cls} disabled:opacity-50`}>{body}</button>
}
