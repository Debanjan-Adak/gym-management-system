/** Every way a date might be typed into a search box: 7 Dec, 07 Dec 2026, December 2026, 2026-12-07. */
export const dateWords = (iso: string | null | undefined) => {
  if (!iso) return ''
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  const f = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' })
  return `${iso.slice(0, 10)} ${f({ day: 'numeric', month: 'short' })} ${f({ day: '2-digit', month: 'short', year: 'numeric' })} ${f({ month: 'long', year: 'numeric' })}`
}
