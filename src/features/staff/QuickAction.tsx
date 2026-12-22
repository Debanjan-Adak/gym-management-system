import type { Icon } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { Spinner } from '@/components/ui/spinner'

/** One action with a person: a plain icon over its name, up to six to a row on a 360px phone. `href` opens the phone's own app. */
export function QuickAction({ label, Icon: I, colour, to, href, onClick, busy }: { label: string; Icon: Icon; colour?: string; to?: string; href?: string; onClick?: () => void; busy?: boolean }) {
  const cls = 'kit-row flex min-h-14 min-w-11 flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] text-xs font-bold'
  const body = <>{busy ? <span className="grid size-6 place-items-center"><Spinner /></span> : <I size={24} weight="fill" color={colour} aria-hidden="true" />}<span>{label}</span></>
  if (to) return <Link to={to} className={cls}>{body}</Link>
  if (href) return <a href={href} {...(href.startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' })} className={cls}>{body}</a>
  return <button type="button" onClick={onClick} disabled={busy} className={cls}>{body}</button>
}
