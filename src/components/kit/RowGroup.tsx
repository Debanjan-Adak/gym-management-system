import { CaretRight, type Icon as IconType } from '@phosphor-icons/react'
import { Children, type ReactNode } from 'react'
import { Link } from 'react-router'
import { tagCls, type Tone as TagTone } from '@/components/shared/styles'
import { RoundButton, type RoundAction } from './RoundButton'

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
  /** Under a tab that already says the title: the heading shows only when it carries an action. */
  bare?: boolean
  /** What the scroll marker says while this group is beside it, for a list that can run long. */
  mark?: string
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
export function RowGroup({ title, count, action, children, empty = 'Nothing here yet.', loading, skeletonRows = 3, className = '', bare, mark }: RowGroupProps) {
  const none = Children.toArray(children).length === 0
  return (
    <section data-mark={mark} aria-label={title} aria-busy={loading || undefined} className={className}>
      {(!bare || action) && <div className="flex min-h-12 items-center justify-between gap-3">
        <h2 className="min-w-0 break-words text-lg font-extrabold leading-6">
          {title}
          {count != null && !loading && <span className="kit-note ml-2 font-bold tabular-nums">{count}</span>}
        </h2>
        {action && <RoundButton {...action} />}
      </div>}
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
  /** For a sentence instead of a name: the title may take two lines. */
  wrap?: boolean
  /** One line under the title. */
  line?: ReactNode
  /** Usually <Avatar name={...} path={...} />. Wins over `icon`. */
  avatar?: ReactNode
  /** A plain filled icon, shown when there is no avatar. Never put it in a circle. */
  icon?: IconType
  status?: { label: string; tone: TagTone }
  to?: string
  onClick?: () => void
  /** A <RowMenu> at the very end; it sits outside the link. */
  menu?: ReactNode
  /** What the scroll marker says beside this row (its date or time), for a list that can run long. */
  mark?: string
}

/**
 * One row of a RowGroup, always two lines tall: avatar or icon, title, one line, and on the right a status pill, or a chevron when
 * there is no status. Long names are cut with "…", they never wrap unless `wrap` is set.
 *
 * @example
 * <Row title="Asha Rao" line="Monthly, ends 4 Jan" avatar={<Avatar name="Asha Rao" />} status={{ label: 'Due', tone: 'warn' }} to="/owner/members/1" />
 */
export function Row({ title, wrap, line, avatar, icon: Icon, status, to, onClick, menu, mark }: RowProps) {
  const body = (
    <>
      {avatar ?? (Icon && <Icon size={28} weight="fill" className="kit-icon shrink-0" aria-hidden="true" />)}
      <span className="min-w-0 flex-1">
        <span className={`${wrap ? 'line-clamp-2' : 'block truncate max-[359px]:line-clamp-2 max-[359px]:whitespace-normal'} break-words text-base font-[600] leading-6`}>{title}</span>
        {line && <span className="kit-note block truncate text-base leading-6 max-[359px]:line-clamp-2 max-[359px]:whitespace-normal">{line}</span>}
        {/* Too narrow for the pill beside the words: it goes under them. */}
        {status && <span className={`${tagCls(status.tone)} mt-1 min-[360px]:hidden`}>{status.label}</span>}
      </span>
      {status && <span className={`${tagCls(status.tone)} max-[359px]:hidden`}>{status.label}</span>}
      {(to || onClick) && !status && !menu && <CaretRight size={20} weight="bold" className="kit-note kit-chevron shrink-0" aria-hidden="true" />}
    </>
  )
  const cls = `flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-3 rounded-[inherit] py-3 pl-4 text-left ${menu ? 'pr-1' : 'pr-4'}`
  return (
    <li data-mark={mark} className={`kit-tone-ink kit-card flex items-center rounded-[var(--radius-md)] ${menu ? 'pr-2' : ''}`}>
      {to ? <Link to={to} onClick={onClick} className={`kit-row ${cls}`}>{body}</Link>
        : onClick ? <button type="button" onClick={onClick} className={`kit-row ${cls}`}>{body}</button>
          : <div className={cls}>{body}</div>}
      {menu}
    </li>
  )
}
