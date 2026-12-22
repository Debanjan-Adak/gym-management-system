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
 * A list: title, count and action on the page itself, then each row as its own ink card (Figma board 15 and 40).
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
    <section aria-label={title} aria-busy={loading || undefined} className={`kit-enter ${className}`}>
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h2 className="min-w-0 break-words text-lg font-extrabold leading-6">
          {title}
          {count != null && !loading && <span className="kit-note ml-2 font-bold tabular-nums">{count}</span>}
        </h2>
        {action && <RoundButton {...action} />}
      </div>
      {loading ? (
        <ul aria-hidden="true" className="mt-2 flex flex-col gap-2">
          {Array.from({ length: skeletonRows }, (_, i) => (
            <li key={i} className="kit-tone-ink kit-card flex min-h-[4.5rem] items-center gap-3 rounded-[var(--radius-md)] px-4 py-3">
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
        <p className="kit-tone-ink kit-card kit-note mt-2 rounded-[var(--radius-md)] p-4 text-base">{empty}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2">{children}</ul>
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
  /** A plain filled icon, shown when there is no avatar. Never put it in a circle. */
  icon?: IconType
  /** @deprecated Has no effect: icons carry no colour of their own. */
  iconTone?: Tone
  status?: { label: string; tone: TagTone }
  to?: string
  onClick?: () => void
  /** A <RowMenu> at the very end; it sits outside the link. */
  menu?: ReactNode
  /** @deprecated Titles always stay on one line. */
  truncate?: boolean
}

/**
 * One row of a RowGroup, always two lines tall: avatar or icon, title, one line, and on the right a status pill, or a chevron when
 * there is no status. Long names are cut with "…", they never wrap.
 *
 * @example
 * <Row title="Asha Rao" line="Monthly, ends 4 Jan" avatar={<Avatar name="Asha Rao" />} status={{ label: 'Due', tone: 'warn' }} to="/owner/members/1" />
 */
export function Row({ title, line, avatar, icon: Icon, status, to, onClick, menu }: RowProps) {
  const body = (
    <>
      {avatar ?? (Icon && <Icon size={28} weight="fill" className="shrink-0" aria-hidden="true" />)}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-bold leading-6">{title}</span>
        {line && <span className="kit-note block truncate text-base leading-6">{line}</span>}
      </span>
      {status && <span className={tagCls(status.tone)}>{status.label}</span>}
      {(to || onClick) && !status && !menu && <CaretRight size={20} weight="bold" className="kit-note shrink-0" aria-hidden="true" />}
    </>
  )
  const cls = `flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-3 rounded-[inherit] py-3 pl-4 text-left ${menu ? 'pr-1' : 'pr-4'}`
  return (
    <li className={`kit-tone-ink kit-card flex items-center rounded-[var(--radius-md)] ${menu ? 'pr-2' : ''}`}>
      {to ? <Link to={to} onClick={onClick} className={`kit-row ${cls}`}>{body}</Link>
        : onClick ? <button type="button" onClick={onClick} className={`kit-row ${cls}`}>{body}</button>
          : <div className={cls}>{body}</div>}
      {menu}
    </li>
  )
}
