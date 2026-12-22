import { CaretRight, type Icon as IconType } from '@phosphor-icons/react'
import { Children, type ReactNode } from 'react'
import { Link } from 'react-router'
import { tagCls, type Tone as TagTone } from '@/components/shared/styles'
import { RoundButton, type RoundAction } from './RoundButton'
import type { Tone } from './types'

export type RowGroupProps = {
  title: string
  /** Shown beside the title. */
  count?: number
  action?: RoundAction
  /** <Row> elements. */
  children?: ReactNode
  /** The line shown when there are no rows. */
  empty?: string
  loading?: boolean
  /** Placeholder rows while loading. */
  skeletonRows?: number
  className?: string
}

/**
 * One ink card holding a list: title, count, action, then rows.
 *
 * @example
 * <RowGroup title="Payments" count={bills.length} empty="No payments yet." loading={isLoading}
 *   action={{ label: 'Add payment', Icon: Plus, onClick: openAdd }}>
 *   {bills.map((b) => <Row key={b.id} title={b.name} line={b.date} status={{ label: 'Paid', tone: 'good' }} to={`/owner/payments/${b.id}`} />)}
 * </RowGroup>
 */
export function RowGroup({ title, count, action, children, empty = 'Nothing here yet.', loading, skeletonRows = 3, className = '' }: RowGroupProps) {
  const none = Children.toArray(children).length === 0
  return (
    <section aria-label={title} aria-busy={loading || undefined} className={`kit-tone-ink kit-card kit-enter rounded-[var(--radius-lg)] p-4 ${className}`}>
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h2 className="min-w-0 break-words text-lg font-extrabold leading-6">
          {title}
          {count != null && !loading && <span className="kit-note ml-2 font-bold tabular-nums">{count}</span>}
        </h2>
        {action && <RoundButton {...action} />}
      </div>
      {loading ? (
        <ul aria-hidden="true" className="mt-2 flex flex-col gap-1">
          {Array.from({ length: skeletonRows }, (_, i) => (
            <li key={i} className="flex min-h-16 items-center gap-3 py-2">
              <span className="skeleton size-11 shrink-0 rounded-full" />
              <span className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="skeleton h-4 w-40 max-w-full rounded-full" />
                <span className="skeleton h-4 w-24 rounded-full" />
              </span>
              <span className="skeleton h-7 w-16 shrink-0 rounded-full" />
            </li>
          ))}
        </ul>
      ) : none ? (
        <p className="kit-note py-4 text-base">{empty}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-1">{children}</ul>
      )}
    </section>
  )
}

export type RowProps = {
  title: string
  /** One line under the title. */
  line?: ReactNode
  /** Usually <Avatar name={...} path={...} />. Wins over `icon`. */
  avatar?: ReactNode
  /** Shown in a round chip when there is no avatar. */
  icon?: IconType
  iconTone?: Tone
  status?: { label: string; tone: TagTone }
  to?: string
  onClick?: () => void
  /** A <RowMenu> at the very end; it sits outside the link. */
  menu?: ReactNode
  /** Cut the title at one line instead of wrapping to two. */
  truncate?: boolean
}

/**
 * One row of a RowGroup: avatar or icon, title, one line, status pill and chevron kept on the right.
 *
 * @example
 * <Row title="Asha Rao" line="Monthly, ends 4 Jan" avatar={<Avatar name="Asha Rao" />} status={{ label: 'Due', tone: 'warn' }} to="/owner/members/1" />
 */
export function Row({ title, line, avatar, icon: Icon, iconTone = 'orange', status, to, onClick, menu, truncate }: RowProps) {
  const body = (
    <>
      {avatar ?? (Icon && <span aria-hidden="true" className={`kit-tone-${iconTone} kit-card grid size-11 shrink-0 place-items-center rounded-full`}><Icon size={24} weight="fill" /></span>)}
      <span className="min-w-0 flex-1">
        <span className={`block text-base font-bold leading-6 ${truncate ? 'truncate' : 'line-clamp-2 break-words'}`}>{title}</span>
        {line && <span className="kit-note block truncate text-base leading-6">{line}</span>}
      </span>
      {status && <span className={tagCls(status.tone)}>{status.label}</span>}
      {(to || onClick) && <CaretRight size={20} weight="bold" className="kit-note shrink-0" aria-hidden="true" />}
    </>
  )
  const cls = 'flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-[var(--radius-md)] py-2 text-left'
  return (
    <li className="flex items-center gap-1">
      {to ? <Link to={to} onClick={onClick} className={`kit-row ${cls}`}>{body}</Link>
        : onClick ? <button type="button" onClick={onClick} className={`kit-row ${cls}`}>{body}</button>
          : <div className={cls}>{body}</div>}
      {menu}
    </li>
  )
}
