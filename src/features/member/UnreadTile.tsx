import { Link } from 'react-router'
import { useNotifications } from './api'

export function UnreadTile() {
  const { data } = useNotifications()
  const unread = data?.filter((n) => !n.read_at).length ?? 0
  return (
    <Link to="/member/notifications" className="col-span-2 flex min-h-14 items-center justify-between rounded-[var(--radius-lg)] border bg-card px-5">
      <span className="font-semibold">Notifications</span>
      <span className="text-sm text-muted-foreground">{unread > 0 ? `${unread} unread` : 'All read'}</span>
    </Link>
  )
}
