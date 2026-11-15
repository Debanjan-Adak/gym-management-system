import { Bell } from '@phosphor-icons/react'
import { Link } from 'react-router'

/** The bell at the top left of every phone screen. On PC the side rail carries Notifications instead. */
export function NotificationBell({ to, unread }: { to: string; unread: number }) {
  return (
    <div className="mb-2 flex h-12 items-center lg:hidden">
      <Link
        to={to}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative grid size-12 place-items-center rounded-full border bg-card"
      >
        <Bell size={24} weight={unread > 0 ? 'fill' : 'regular'} aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-accent px-1 font-dot text-xs leading-5 text-black" aria-hidden="true">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </Link>
    </div>
  )
}
