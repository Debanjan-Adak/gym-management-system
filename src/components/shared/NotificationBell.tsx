import { Bell } from '@phosphor-icons/react'
import { Link } from 'react-router'

/** The bell at the top right of each main tab on a phone, on the same line as the page title. The layout reserves room
 *  for it (see the pr-14 rule on the first child). On a PC, `inHeader` puts it beside the markr. mark (owner and
 *  reception); member and trainer have Notifications in the side rail instead. */
export function NotificationBell({ to, unread, inHeader, besideAccount }: { to: string; unread: number; inHeader?: boolean; /** Leaves the corner to the person's picture. */ besideAccount?: boolean }) {
  return (
      <Link
        to={to}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className={`z-10 size-12 place-items-center rounded-full kit-tone-ink kit-card kit-press ${inHeader ? 'relative hidden lg:grid' : `absolute ${besideAccount ? 'right-[4.5rem]' : 'right-4'} top-[calc(max(1rem,env(safe-area-inset-top))-4px)] grid lg:hidden`}`}
      >
        <Bell size={24} weight={unread > 0 ? 'fill' : 'regular'} aria-hidden="true" />
        {unread > 0 && (
          <span key={unread} className="kit-bubble absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-semibold leading-5 text-black" aria-hidden="true">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </Link>
  )
}
