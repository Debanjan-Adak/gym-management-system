// The numbers behind "Coming today". Pure, so it can be tested without a browser.

const HOUR = 3_600_000
const IST = 5.5 * HOUR

const clock = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`
const hourOf = (time: string) => Math.floor((Date.parse(time) + IST) / HOUR)

/** Whether someone's planned time is this hour (India time) or later. No time, as for a yoga class, counts too. */
export const stillComing = (at: string | null, now: number) => at == null || hourOf(at) >= Math.floor((now + IST) / HOUR)

/** From the planned count per hour and the time now: a bar for every hour from this one (India time) to the last planned
 *  one, or for every two on a long day. `total` is those still to come. `yoga` is those planned with no time (not in the rows).
 *  `tags` says where each hour's label goes: 0 not written, 1 under the bar, 2 one line lower, clear of "Now". */
export function comingHours(rows: { hour_start: string; planned_count: number }[], now: number, yoga = 0) {
  const from = Math.floor((now + IST) / HOUR)
  const counts = new Map<number, number>()
  let past = false
  for (const r of rows) {
    const at = hourOf(r.hour_start)
    if (Number.isNaN(at) || r.planned_count <= 0) continue
    if (at < from) past = true
    else counts.set(at, (counts.get(at) ?? 0) + r.planned_count)
  }
  const length = counts.size ? Math.max(...counts.keys()) - from + 1 : 0
  const group = (size: number) => Array.from({ length: Math.ceil(length / size) }, (_, i) => ({
    label: i ? clock((from + i * size) % 24) : 'Now',
    value: Array.from({ length: size }, (_, h) => counts.get(from + i * size + h) ?? 0).reduce((a, b) => a + b),
  }))
  // A phone's 300px holds 12 bars of two digits (25px each), but only 9 of three digits (33px each).
  let size = Math.max(1, Math.ceil(length / 12))
  if (group(size).some((h) => h.value >= 100)) size = Math.max(size, Math.ceil(length / 9))
  const hours = group(size)
  const most = Math.max(0, ...hours.map((h) => h.value))
  const busiest = most ? hours.findIndex((h) => h.value === most) : -1
  // About six labels fit across a phone. The busiest and Now always have one, then hours with people, biggest first,
  // then empty hours where there is still room.
  const step = Math.max(1, Math.ceil(hours.length / 6))
  const tags = hours.map(() => 0)
  if (most) {
    tags[0] = 1
    tags[busiest] = busiest > 0 && busiest < step ? 2 : 1
    for (const i of hours.map((_, i) => i).sort((a, b) => hours[b].value - hours[a].value)) {
      if (!tags[i] && tags.every((t, j) => !t || Math.abs(i - j) >= step)) tags[i] = 1
    }
  }
  return {
    hours,
    total: hours.reduce((n, h) => n + h.value, 0),
    busiest,
    tags,
    note: most ? `Most at ${clock((from + busiest * size) % 24)}` : yoga ? `${yoga} for yoga` : past ? 'Nobody else today' : 'Nobody yet',
  }
}
