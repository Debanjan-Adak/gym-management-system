import { Bell } from '@phosphor-icons/react'
import { Link } from 'react-router'

/** The bell at the top right of every phone screen, on the same line as the page title. The layout reserves room
 *  for it (see the pr-14 rule on the first child), and on PC the side rail carries Notifications instead. */
export function NotificationBell({ to, unread }: { to: string; unread: number }) {
  return (
      <Link
        to={to}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className="absolute right-4 top-3.5 z-10 grid size-11 place-items-center rounded-full border bg-card lg:hidden"
      >
        <Bell size={24} weight={unread > 0 ? 'fill' : 'regular'} aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-semibold leading-5 text-black" aria-hidden="true">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </Link>
  )
}
