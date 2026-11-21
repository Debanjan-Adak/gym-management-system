import type { ReactNode } from 'react'
import { Link } from 'react-router'

// The one list style for every list in the app, modelled on the notifications card: a single bordered card with an optional
// header (title, small icon actions, tabs), then rows split by dashed dividers. A row is an avatar, a line of
// "name action target", the date on the left and the time ago on the right, and an optional shaded message block.

export function ListCard({ children, empty, title, subtitle, actions, tabs, className = '' }: {
  children: ReactNode; empty?: string; title?: string; subtitle?: ReactNode; actions?: ReactNode; tabs?: ReactNode; className?: string
}) {
  return (
    <div className={`rounded-[var(--radius-lg)] border bg-card px-4 lg:px-6 ${className}`}>
      {(title || actions || tabs) && (
        <div className="flex flex-col gap-3 border-b border-dashed border-border pb-4 pt-4 lg:pt-5">
          {(title || actions) && (
            <div className="flex min-h-10 items-center justify-between gap-3">
              {title && (
                <div className="min-w-0">
                  <h2 className="text-lg font-extrabold leading-none">{title}</h2>
                  {subtitle && <p className="mt-1.5 truncate text-sm text-muted-foreground tabular-nums">{subtitle}</p>}
                </div>
              )}
              {actions && <div className="ml-auto flex items-center gap-1">{actions}</div>}
            </div>
          )}
          {tabs && <div className="min-w-0">{tabs}</div>}
        </div>
      )}
      {empty && <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>}
      <ul className="divide-y divide-dashed divide-border">{children}</ul>
    </div>
  )
}

/** A small round icon button for a card header (for example "Mark all read" or "Export"). */
export function IconAction({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground disabled:opacity-40">
      {children}
    </button>
  )
}

/** A round avatar. With a name it shows initials (there are no profile photos yet); otherwise it shows the icon passed in. */
export function Avatar({ name, children }: { name?: string | null; children?: ReactNode }) {
  const initials = (name ?? '')
    .replace(/@.*/, '')
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')
  return (
    <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full border border-border bg-secondary">
      {children ?? <span className="font-dot text-xl leading-none">{initials || '?'}</span>}
    </span>
  )
}

export function ListRow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <li className={`cv-auto py-4 ${className}`}>{children}</li>
}

/** The common row shape: a title on the left and a value or tag on the right, with a muted line underneath. */
export function RowHead({ title, aside, sub }: { title: ReactNode; aside?: ReactNode; sub?: ReactNode }) {
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 font-semibold">{title}</p>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      {sub && <div className="mt-0.5 text-xs text-[var(--text-faint)]">{sub}</div>}
    </>
  )
}

/** A row in the notifications style. `who` is bold, `action` muted, `target` bold again. `aside` sits at the top right
 *  (an unread dot, a tag or a figure). `content` goes in a shaded block, `children` below it (buttons). */
export function ListItem({ avatar, who, action, target, date, ago, aside, unread, content, to, children }: {
  avatar: ReactNode; who: ReactNode; action?: ReactNode; target?: ReactNode; date?: ReactNode; ago?: ReactNode
  aside?: ReactNode; unread?: boolean; content?: ReactNode; to?: string; children?: ReactNode
}) {
  const body = (
    <div className="flex gap-3">
      {avatar}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 text-base leading-snug">
              <span className="font-semibold">{who}</span>
              {action && <span className="text-muted-foreground"> {action} </span>}
              {target && <span className="font-semibold">{target}</span>}
            </p>
            {aside ?? (unread && <span className="mt-2 size-2 shrink-0 rounded-full bg-[var(--success)]" aria-label="Unread" />)}
          </div>
          {(date || ago) && (
            <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-[var(--text-faint)]">
              <span>{date}</span>
              <span>{ago}</span>
            </div>
          )}
        </div>
        {content && <div className="rounded-lg bg-secondary p-2.5 text-sm">{content}</div>}
        {children}
      </div>
    </div>
  )
  return <ListRow>{to ? <Link to={to} className="block">{body}</Link> : body}</ListRow>
}
