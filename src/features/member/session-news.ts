import { istParts } from '../owner/ist'

type Notice = { notification_type: string; title: string; data: unknown; read_at: string | null }

/** The tag on a booked session until its notice is read: the trainer moved it, or has just booked it. */
export function sessionNews(notices: Notice[], session: { id: string; starts_at: string }): { label: string; tone: 'warn' | 'info' } | undefined {
  const day = istParts(session.starts_at).date
  for (const n of notices) {
    if (n.read_at || n.notification_type !== 'appointment') continue
    const about = (n.data ?? {}) as { appointment_id?: string; days?: string[] }
    if (about.appointment_id === session.id) return n.title.includes('moved') ? { label: 'Moved', tone: 'warn' } : { label: 'New', tone: 'info' }
    if (about.days?.includes(day)) return { label: 'New', tone: 'info' }
  }
  return undefined
}
