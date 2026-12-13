import { APP_ICON } from '@/features/public/api'
import { MARKR_LOGO } from '@/lib/brand'
import { formatDate } from '@/lib/format'
import { CARD_H, CARD_W, fit, loadCardFonts, readTokens, text } from './drawCard'

// The welcome card made for a new member: the facts the front desk hands over, with the gym's logo and markr.
// Same canvas size and design tokens as the member's own card.

export type WelcomeData = {
  name: string | null
  gender: string | null
  registeredOn: string | null // ISO timestamp
  plan: string | null
  start: string | null // yyyy-mm-dd
  end: string | null // yyyy-mm-dd
  address: string | null
  gym: string | null
}

const GENDER: Record<string, string> = { MALE: 'Male', FEMALE: 'Female', OTHER: 'Other' }
const day = (d: string | null) => (d ? formatDate(`${d}T00:00:00+05:30`) : null)

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((ok) => {
    const img = new Image()
    img.crossOrigin = 'anonymous' // a stored logo comes from another host; without CORS the PNG could not be saved
    img.onload = () => ok(img)
    img.onerror = () => ok(null)
    img.src = src
  })
}

export type WelcomeImages = { gym: HTMLImageElement | null; markr: HTMLImageElement | null }

/** Fonts and both logos, before the first draw. */
export async function loadWelcomeAssets(gymLogo?: string | null): Promise<WelcomeImages> {
  const [, logo, markr] = await Promise.all([loadCardFonts(), gymLogo ? loadImage(gymLogo) : null, loadImage(MARKR_LOGO)])
  return { gym: logo ?? (await loadImage(APP_ICON)), markr }
}

/** Splits text into at most `max` lines that fit `width`; the last line ends in … when cut. */
function wrap(ctx: CanvasRenderingContext2D, s: string, width: number, max: number) {
  const words = s.replace(/\s+/g, ' ').trim().split(' ')
  const out: string[] = []
  let line = ''
  for (const w of words) {
    const next = line ? `${line} ${w}` : w
    if (ctx.measureText(next).width <= width) { line = next; continue }
    if (line) out.push(line)
    line = w
    if (out.length === max) break
  }
  if (out.length < max && line) out.push(line)
  if (out.length === max && out.join(' ').length < s.replace(/\s+/g, ' ').trim().length) {
    let last = out[max - 1]
    while (last && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1)
    out[max - 1] = `${last.trimEnd()}…`
  }
  return out
}

export function drawWelcomeCard(canvas: HTMLCanvasElement, d: WelcomeData, img: WelcomeImages) {
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const t = readTokens()
  const P = 56
  ctx.clearRect(0, 0, CARD_W, CARD_H)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(0, 0, CARD_W, CARD_H, 40)
  ctx.clip()

  ctx.fillStyle = t.surface
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  // Accent band on the left edge.
  ctx.fillStyle = t.accent
  ctx.fillRect(0, 0, 14, CARD_H)

  // Top: gym logo and name, then the card title on the right.
  const logo = 96
  if (img.gym) ctx.drawImage(img.gym, P, P - 16, logo, logo)
  const gym = d.gym?.trim() || 'Gym'
  const gx = img.gym ? P + logo + 20 : P
  const gymPx = fit(ctx, gym, 520, 38, (px) => `800 ${px}px ${t.display}`, 22)
  text(ctx, gym, gx, P + 42, { font: `800 ${gymPx}px ${t.display}`, color: t.text })
  text(ctx, 'MEMBER CARD', CARD_W - P, P + 38, { font: `700 24px ${t.dot}`, color: t.accent, align: 'right', spacing: 4 })

  // Name.
  const name = d.name?.trim() || 'Member'
  const namePx = fit(ctx, name, CARD_W - 2 * P, 60, (px) => `800 ${px}px ${t.display}`, 30)
  text(ctx, name, P, 214, { font: `800 ${namePx}px ${t.display}`, color: t.text })

  // Facts in two columns.
  const label = (s: string, x: number, y: number) => text(ctx, s.toUpperCase(), x, y, { font: `600 18px ${t.body}`, color: t.muted, spacing: 2 })
  const value = (s: string, x: number, y: number, w: number) => {
    const px = fit(ctx, s, w, 28, (n) => `600 ${n}px ${t.body}`, 18)
    text(ctx, s, x, y, { font: `600 ${px}px ${t.body}`, color: t.text })
  }
  const c1 = P
  const c2 = CARD_W / 2 + 10
  const cw = CARD_W / 2 - P - 20
  const start = day(d.start)
  const end = day(d.end)
  label('Gender', c1, 270); value(d.gender ? (GENDER[d.gender] ?? d.gender) : '–', c1, 304, cw)
  label('Registered on', c2, 270); value(d.registeredOn ? formatDate(d.registeredOn) : '–', c2, 304, cw)
  label('Plan', c1, 352); value(d.plan?.trim() || 'No plan yet', c1, 386, cw)
  label('Validity', c2, 352); value(start && end ? `${start} – ${end}` : end ? `Till ${end}` : '–', c2, 386, cw)

  label('Address', c1, 434)
  ctx.font = `500 24px ${t.body}`
  const lines = d.address?.trim() ? wrap(ctx, d.address, CARD_W - 2 * P - 150, 2) : ['–']
  lines.forEach((l, i) => text(ctx, l, c1, 468 + i * 32, { font: `500 24px ${t.body}`, color: t.text }))

  // Bottom right: markr.
  if (img.markr) {
    const h = 34
    const w = (img.markr.width / img.markr.height) * h
    ctx.drawImage(img.markr, CARD_W - P - w, CARD_H - P - h + 8, w, h)
  }
  ctx.restore()
}

/** The message sent with the card. */
export const welcomeText = (d: WelcomeData) => {
  const name = d.name?.trim() || 'there'
  const gym = d.gym?.trim() || 'the gym'
  const plan = d.plan?.trim()
  const end = day(d.end)
  return `Welcome to ${gym}, ${name}! Your membership card is attached.${plan ? ` Plan: ${plan}` : ''}${end ? `, valid till ${end}` : ''}${plan || end ? '.' : ''}`
}
