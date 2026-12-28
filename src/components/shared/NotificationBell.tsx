import { Bell } from '@phosphor-icons/react'
import { Link } from 'react-router'

/** The bell at the top right of each main tab on a phone, on the same line as the page title. The layout places it
 *  and the title row keeps room for it (--bell-room). On a PC, `inHeader` puts it beside the markr. mark (owner and
 *  reception); member and trainer have Notifications in the side rail instead. */
export function NotificationBell({ to, unread, inHeader, on }: { to: string; unread: number; inHeader?: boolean; /** Its page is open. */ on?: boolean }) {
  return (
      <Link
        to={to}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-current={on ? 'page' : undefined}
        className={`relative size-12 place-items-center rounded-full kit-press ${on ? 'bg-accent text-accent-foreground' : 'kit-tone-ink kit-card'} ${inHeader ? 'hidden lg:grid' : 'grid'}`}
      >
        <Bell size={24} weight={unread > 0 ? 'fill' : 'regular'} aria-hidden="true" />
        {unread > 0 && (
          <span key={unread} className={`absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full px-1 text-xs font-semibold leading-5 ${on ? 'bg-black text-white' : 'kit-bubble bg-accent text-black'}`} aria-hidden="true">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </Link>
  )
}
