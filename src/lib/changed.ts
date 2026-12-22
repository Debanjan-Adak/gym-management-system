const plain = (v: unknown) => (v == null || Number.isNaN(v) ? '' : typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : typeof v === 'object' ? JSON.stringify(v) : String(v))

/** Whether a form differs from what it opened with. Something typed and taken out again, an empty number, or a stray space is not a change. */
export const changed = <T extends object>(from: T, now: { [K in keyof T]?: unknown }) =>
  (Object.keys(from) as (keyof T)[]).some((k) => now[k] !== undefined && plain(now[k]) !== plain(from[k]))
