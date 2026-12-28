import { placesFor, SOMEWHERE, type Role } from './places'

// What send-feedback is given. The server adds who sent it, when and which gym: none of that is sent from here.

export const MAX_PLACE = 80
export const MAX_DETAILS = 2000
const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi

export function feedbackPayload({ role, place, own, details, pathname, screenshot }: {
  role: Role; place: string; own: string; details: string; pathname: string; screenshot: string | null
}) {
  const where = (place === SOMEWHERE ? own : placesFor(role).find((p) => p.value === place)?.label ?? '').trim().slice(0, MAX_PLACE)
  const what = details.trim().slice(0, MAX_DETAILS)
  if (!where || !what) return null
  return {
    place: where,
    details: what,
    // The kind of page, never whose.
    page: pathname.replace(ID, ':id'),
    app_version: typeof __BUILD__ === 'string' ? __BUILD__ : 'dev',
    ...(screenshot ? { screenshot } : {}),
  }
}
