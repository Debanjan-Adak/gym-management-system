import { Bell } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { useNotifications } from './api'

export function UnreadTile() {
  const { data } = useNotifications()
  const unread = data?.filter((n) => !n.read_at).length ?? 0
  return (
    <Link to="/member/notifications" className="col-span-2 flex lg:col-span-4 min-h-14 items-center justify-between rounded-[var(--radius-lg)] border bg-card px-5">
      <span className="flex items-center gap-3 font-semibold"><Bell size={22} className="text-muted-foreground" aria-hidden="true" />Notifications</span>
      <span className="text-sm text-muted-foreground">{unread > 0 ? `${unread} unread` : 'All read'}</span>
    </Link>
  )
}
