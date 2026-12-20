import { APP_ICON } from '@/features/public/api'
import { drawMarkr } from '@/lib/brand'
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

export type WelcomeImages = { gym: HTMLImageElement | null }

/** Fonts and both logos, before the first draw. */
export async function loadWelcomeAssets(gymLogo?: string | null): Promise<WelcomeImages> {
  const [, logo] = await Promise.all([loadCardFonts(), gymLogo ? loadImage(gymLogo) : null])
  return { gym: logo ?? (await loadImage(APP_ICON)) }
}

export function drawWelcomeCard(canvas: HTMLCanvasElement, d: WelcomeData, img: WelcomeImages) {
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const t = readTokens()
  const css = getComputedStyle(document.documentElement)
  const ink = css.getPropertyValue('--occ-fg').trim() || '#0a0a0a'
  const P = 56
  ctx.clearRect(0, 0, CARD_W, CARD_H)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(0, 0, CARD_W, CARD_H, 40)
  ctx.clip()

  // A membership pass: the soft lilac of the app's tiles, two round shapes behind the lower right.
  ctx.fillStyle = css.getPropertyValue('--ref-lilac').trim() || '#c9bdf7'
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  ctx.fillStyle = css.getPropertyValue('--ref-pink').trim() || '#f3c6df'
  ctx.beginPath()
  ctx.arc(CARD_W - 40, CARD_H + 20, 250, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = css.getPropertyValue('--ref-yellow').trim() || '#f4ee6c'
  ctx.beginPath()
  ctx.arc(CARD_W - 40, CARD_H + 20, 120, 0, Math.PI * 2)
  ctx.fill()

  // Top: the gym's logo and name.
  const logo = 88
  if (img.gym) ctx.drawImage(img.gym, P, P - 16, logo, logo)
  const gym = d.gym?.trim() || 'Gym'
  const gx = img.gym ? P + logo + 20 : P
  const gymPx = fit(ctx, gym, CARD_W - gx - P, 40, (px) => `800 ${px}px ${t.display}`, 22)
  text(ctx, gym, gx, P + 40, { font: `800 ${gymPx}px ${t.display}`, color: ink })

  // Big name, then the plan as a dark pill.
  const name = d.name?.trim() || 'Member'
  const namePx = fit(ctx, name, CARD_W - 2 * P, 96, (px) => `800 ${px}px ${t.display}`, 36)
  text(ctx, name, P, 300, { font: `800 ${namePx}px ${t.display}`, color: ink })
  const plan = d.plan?.trim() || 'No plan yet'
  const planPx = fit(ctx, plan, CARD_W - 2 * P - 64, 32, (px) => `700 ${px}px ${t.body}`, 20)
  ctx.font = `700 ${planPx}px ${t.body}`
  const pill = Math.min(ctx.measureText(plan).width + 64, CARD_W - 2 * P)
  ctx.fillStyle = ink
  ctx.beginPath()
  ctx.roundRect(P, 336, pill, 64, 32)
  ctx.fill()
  text(ctx, plan, P + 32, 336 + 42, { font: `700 ${planPx}px ${t.body}`, color: '#ffffff' })

  // Valid till, large, and the day they joined.
  const end = day(d.end)
  text(ctx, 'Valid till', P, 470, { font: `600 24px ${t.body}`, color: ink, alpha: 0.7 })
  text(ctx, end ?? '–', P, 530, { font: `800 56px ${t.display}`, color: ink })
  if (d.registeredOn) {
    text(ctx, 'Member since', 480, 470, { font: `600 24px ${t.body}`, color: ink, alpha: 0.7 })
    text(ctx, formatDate(d.registeredOn), 480, 530, { font: `800 40px ${t.display}`, color: ink })
  }

  // Bottom right: markr. (dot font, loaded by loadCardFonts).
  drawMarkr(ctx, CARD_W - P, CARD_H - P + 4, 40, 'right')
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
