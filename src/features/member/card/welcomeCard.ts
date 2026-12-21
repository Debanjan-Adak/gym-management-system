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

/** `gym` is the logo to draw; `own` means it is the gym's own upload (turned into a black silhouette), not the markr. fallback icon. */
export type WelcomeImages = { gym: HTMLImageElement | null; own: boolean }

/** Fonts and both logos, before the first draw. */
export async function loadWelcomeAssets(gymLogo?: string | null): Promise<WelcomeImages> {
  const [, logo] = await Promise.all([loadCardFonts(), gymLogo ? loadImage(gymLogo) : null])
  return logo ? { gym: logo, own: true } : { gym: await loadImage(APP_ICON), own: false }
}

/** The gym's logo as a single-colour silhouette. A transparent logo (white, black or coloured) becomes ink on the card, so it is always
 *  visible; a logo with a solid background keeps its own picture, inside a white rounded square. */
function drawLogo(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, size: number, ink: string, silhouette: boolean) {
  if (!silhouette) { ctx.drawImage(img, x, y, size, size); return }
  const probe = document.createElement('canvas')
  probe.width = probe.height = size
  const p = probe.getContext('2d', { willReadFrequently: true })
  if (!p) return
  const s = Math.min(size / img.width, size / img.height)
  const w = img.width * s
  const h = img.height * s
  p.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
  const corner = p.getImageData(0, 0, 1, 1).data[3]
  if (corner > 200) {
    ctx.save()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.roundRect(x, y, size, size, size / 4)
    ctx.fill()
    ctx.clip()
    ctx.drawImage(probe, x, y)
    ctx.restore()
    return
  }
  // A logo that is already dark keeps its detail; a light or coloured one becomes ink.
  const px = p.getImageData(0, 0, size, size).data
  let sum = 0
  let n = 0
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 128) { sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; n++ }
  if (n > 0 && sum / n < 90) { ctx.drawImage(probe, x, y); return }
  p.globalCompositeOperation = 'source-in'
  p.fillStyle = ink
  p.fillRect(0, 0, size, size)
  ctx.drawImage(probe, x, y)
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
  // The card shows at about a third of its size on a phone, so every size here is three times what the same text would be on the page:
  // nothing under 40px, which lands at 14px or more on screen.
  ctx.clearRect(0, 0, CARD_W, CARD_H)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(0, 0, CARD_W, CARD_H, 40)
  ctx.clip()

  // The bright orange field, with a matrix of dots at the top right (the app's visual language).
  ctx.fillStyle = t.accent
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  const on = [[1, 1, 0, 1], [1, 0, 1, 1], [1, 1, 0, 1], [1, 0, 1, 1], [1, 0, 0, 1]] // an "m" in dots, like the markr. mark
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 4; c++) {
      ctx.globalAlpha = on[r][c] ? 0.9 : 0.14
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.arc(CARD_W - P - 14 - (3 - c) * 40, P + 14 + r * 40, 13, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.globalAlpha = 1

  // Top left: the gym's logo (black) and name.
  const logo = 96
  if (img.gym) drawLogo(ctx, img.gym, P, P - 8, logo, ink, img.own)
  const gym = d.gym?.trim() || 'Gym'
  const gx = img.gym ? P + logo + 20 : P
  const gymPx = fit(ctx, gym, CARD_W - gx - P - 4 * 40 - 24, 52, (px) => `800 ${px}px ${t.display}`, 40)
  text(ctx, gym, gx, P + 56, { font: `800 ${gymPx}px ${t.display}`, color: ink })

  // The name, as large as it fits, then the plan as a black pill.
  const name = d.name?.trim() || 'Member'
  const namePx = fit(ctx, name, CARD_W - 2 * P, 104, (px) => `800 ${px}px ${t.display}`, 56)
  text(ctx, name, P, 350, { font: `800 ${namePx}px ${t.display}`, color: ink })
  const plan = d.plan?.trim() || 'No plan yet'
  const planPx = fit(ctx, plan, CARD_W - 2 * P - 72, 48, (px) => `800 ${px}px ${t.body}`, 40)
  ctx.font = `800 ${planPx}px ${t.body}`
  const pill = Math.min(ctx.measureText(plan).width + 72, CARD_W - 2 * P)
  ctx.fillStyle = ink
  ctx.beginPath()
  ctx.roundRect(P, 384, pill, 84, 42)
  ctx.fill()
  text(ctx, plan, P + 36, 384 + 56, { font: `800 ${planPx}px ${t.body}`, color: '#ffffff' })

  // Valid till: the one date that matters, large. markr. sits at the right.
  const end = day(d.end)
  text(ctx, 'Valid till', P, 532, { font: `700 40px ${t.body}`, color: ink, alpha: 0.8 })
  const endPx = fit(ctx, end ?? '–', 520, 72, (px) => `800 ${px}px ${t.display}`, 48)
  text(ctx, end ?? '–', P, 596, { font: `800 ${endPx}px ${t.display}`, color: ink })
  drawMarkr(ctx, CARD_W - P, CARD_H - P + 4, 56, 'right', ink)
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
