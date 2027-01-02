/** What the owner typed for "Website or Instagram" as a full address: '' when empty, null when it is not one.
 *  "instagram.com/x" gets https:// in front and a bare "@name" is that Instagram account. */
export function toWebsite(typed: string): string | null {
  const v = typed.trim()
  if (!v) return ''
  if (v.startsWith('@')) return /^@[\w.]{1,30}$/.test(v) ? `https://instagram.com/${v.slice(1)}` : null
  const url = /^https?:\/\//i.test(v) ? v : `https://${v}`
  if (/\s/.test(url) || !URL.canParse(url)) return null
  const { hostname, username } = new URL(url)
  return !username && /[^.]\.[a-z0-9-]{2,}$/i.test(hostname) ? url : null
}
