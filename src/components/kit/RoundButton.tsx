import type { Icon } from '@phosphor-icons/react'
import { Link } from 'react-router'

export type RoundAction = {
  /** Read by screen readers; the button shows only the icon. */
  label: string
  Icon: Icon
  to?: string
  onClick?: () => void
  /** A small dot (something unread, a filter in use). Say so in `label` too. */
  badge?: boolean
}

/** The round icon button used by Block, PageHead and RowGroup: 48px, filled. */
export function RoundButton({ label, Icon, to, onClick, badge, className = '' }: RoundAction & { className?: string }) {
  const cls = `kit-round kit-press relative grid size-12 shrink-0 place-items-center rounded-full ${className}`
  const body = (
    <>
      <Icon size={24} weight="bold" aria-hidden="true" />
      {badge && <span aria-hidden="true" className="absolute right-0 top-0 size-3 rounded-full bg-accent" />}
    </>
  )
  return to
    ? <Link to={to} aria-label={label} title={label} onClick={onClick} className={cls}>{body}</Link>
    : <button type="button" aria-label={label} title={label} onClick={onClick} className={cls}>{body}</button>
}
