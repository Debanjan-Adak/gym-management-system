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

export type TemplateVars = {
  name?: string | null
  plan?: string | null
  end_date?: string | null
  days_left?: number | string | null
  gym?: string | null
}

/** Replace {name} {plan} {end_date} {days_left} {gym}. Unknown or empty values become an empty string. */
export function fillTemplate(body: string, vars: TemplateVars): string {
  return body.replace(/\{(name|plan|end_date|days_left|gym)\}/g, (_, key: keyof TemplateVars) => {
    const v = vars[key]
    return v === null || v === undefined ? '' : String(v)
  })
}
