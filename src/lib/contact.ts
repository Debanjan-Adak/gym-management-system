// Free, manual contact links: tel:, wa.me and sms:. Nothing is sent automatically.

/** Normalise an Indian mobile number to +91XXXXXXXXXX. Returns null when it is not a valid 10-digit number. */
export function normalizeIndianPhone(input: string | null | undefined): string | null {
  if (!input) return null
  let digits = input.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  if (!/^[6-9]\d{9}$/.test(digits)) return null
  return `+91${digits}`
}

/** A number as read on screen: the +91 every Indian number starts with is left off. */
export const localPhone = (phone: string) => phone.replace(/^\+91\s*/, '')

export function telHref(phone: string | null | undefined): string | null {
  const p = normalizeIndianPhone(phone)
  return p ? `tel:${p}` : null
}

export function waHref(phone: string | null | undefined, text?: string): string | null {
  const p = normalizeIndianPhone(phone)
  if (!p) return null
  const base = `https://wa.me/${p.slice(1)}`
  return text ? `${base}?text=${encodeURIComponent(text)}` : base
}

/** WhatsApp with the text written: that person's chat when the number is known, otherwise WhatsApp asks who to send it to. */
export const waShare = (text: string, phone?: string | null) => waHref(phone, text) ?? `https://wa.me/?text=${encodeURIComponent(text)}`

/** Opens a WhatsApp link from a tap. Call it before changing any state: a link that is redrawn while it is being followed opens the wrong person.
 *  Where a new window is blocked (an installed app, or after a wait), the same window goes there and the phone hands over to WhatsApp. */
export function openWhatsApp(href: string) {
  const w = window.open(href, '_blank')
  if (w) w.opener = null
  else window.location.href = href
}

function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

/** One sms: link for one or more numbers. Android uses ?body=, iOS uses &body=. */
export function smsHref(phones: (string | null | undefined)[], body?: string): string | null {
  const list = phones.map(normalizeIndianPhone).filter((p): p is string => !!p)
  if (list.length === 0) return null
  const base = `sms:${list.join(',')}`
  if (!body) return base
  return `${base}${isIOS() ? '&' : '?'}body=${encodeURIComponent(body)}`
}
