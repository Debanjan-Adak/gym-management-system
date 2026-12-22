import { formatDate } from '@/lib/format'
import { cardColour } from './cardColour'
import { CARD_H, CARD_W, loadCardFonts, readTokens, text } from './drawCard'

// The member's gym card, laid out like a bank card: one flat pastel, large arcs from the bottom right, ink text.
// Gym, plan, member number, name, validity and (small) photo. No contact or personal details.
// The same picture is the member's own card and the welcome card staff send.

export type WelcomeData = {
  id: string // the user id: picks the card's colour
  name: string | null
  memberNo: number | string | null // the fingerprint number
  plan: string | null
  end: string | null // yyyy-mm-dd
  status: string | null // subscription status
  gym: string | null
}

const STATUS: Record<string, string> = { ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', EXPIRED: 'Expired' }

/** The plan the card shows: running, else frozen, else upcoming, else the last expired one. Never a cancelled or unpaid one. */
export function cardSub<T extends { status: string }>(subs: T[] | undefined): T | null {
  for (const status of Object.keys(STATUS)) {
    const hit = subs?.find((s) => s.status === status)
    if (hit) return hit
  }
  return null
}

const day = (d: string | null) => (d ? formatDate(`${d}T00:00:00+05:30`) : null)

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((ok) => {
    const img = new Image()
    img.crossOrigin = 'anonymous' // stored pictures come from another host; without CORS the PNG could not be saved
    img.onload = () => ok(img)
    img.onerror = () => ok(null)
    img.src = src
  })
}

/** `gym` is the logo to draw; `own` means it is the gym's own upload (adapted so it shows on the card). */
export type WelcomeImages = { gym: HTMLImageElement | null; own: boolean; photo?: HTMLImageElement | null }

/** Fonts, the gym's logo and the person's photo, before the first draw. A picture that will not load is left out. */
export async function loadWelcomeAssets(gymLogo?: string | null, photo?: string | null): Promise<WelcomeImages> {
  const [, logo, face] = await Promise.all([loadCardFonts(), gymLogo ? loadImage(gymLogo) : null, photo ? loadImage(photo) : null])
  return { gym: logo, own: true, photo: face }
}

/** The gym's logo on the pastel card. A logo with a solid background keeps its picture, inside a white rounded square.
 *  A transparent logo keeps its own colours when they show on a pastel; a pale one is redrawn in ink. */
function drawLogo(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, size: number, ink: string, adapt: boolean) {
  if (!adapt) { ctx.drawImage(img, x, y, size, size); return }
  const probe = document.createElement('canvas')
  probe.width = probe.height = size
  const p = probe.getContext('2d', { willReadFrequently: true })
  if (!p) return
  const s = Math.min(size / img.width, size / img.height)
  const w = img.width * s
  const h = img.height * s
  p.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
  // The picture's own corner, not the square's: a wide JPG leaves the square's corner empty.
  const corner = p.getImageData(Math.ceil((size - w) / 2) + 1, Math.ceil((size - h) / 2) + 1, 1, 1).data[3]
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
  const px = p.getImageData(0, 0, size, size).data
  let sum = 0
  let n = 0
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 128) { sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; n++ }
  if (n === 0 || sum / n <= 140) { ctx.drawImage(probe, x, y); return }
  p.globalCompositeOperation = 'source-in'
  p.fillStyle = ink
  p.fillRect(0, 0, size, size)
  ctx.drawImage(probe, x, y)
}

/** Breaks text into lines that fit the width, using the context's current font. Nothing is cut: a word wider than
 *  the line (an email, say) breaks after @ . - _ , and, failing that, between letters. */
function wrap(ctx: CanvasRenderingContext2D, s: string, maxW: number) {
  const fits = (t: string) => ctx.measureText(t.trimEnd()).width <= maxW
  const lines: string[] = []
  let line = ''
  for (const word of s.trim().split(/\s+/)) {
    const joined = line ? `${line} ${word}` : word
    if (fits(joined)) { line = joined; continue }
    if (line && fits(word)) { lines.push(line); line = word; continue }
    if (line) line += ' '
    for (const part of word.match(/[^@._,/-]*[@._,/-]?/g) ?? []) {
      for (const piece of fits(part) ? [part] : Array.from(part)) {
        if (line && !fits(line + piece)) { lines.push(line.trimEnd()); line = '' }
        line += piece
      }
    }
  }
  return line ? [...lines, line] : lines
}

/** Three arcs from the bottom right, in canvas units. HoloCard lays its light inside the same circles. */
export const ARCS = { cx: 880, cy: 735, radii: [670, 505, 340] }

/** Cuts the text with an ellipsis where it would pass the width. Uses the context's current font. */
function clip(ctx: CanvasRenderingContext2D, s: string, maxW: number) {
  if (ctx.measureText(s).width <= maxW) return s
  const chars = Array.from(s)
  while (chars.length > 1 && ctx.measureText(`${chars.join('').trimEnd()}…`).width > maxW) chars.pop()
  return `${chars.join('').trimEnd()}…`
}

/** The member number is the one big figure; gym, name and date are one smaller size, with small labels. A name too long
 *  for two lines beside the date steps down a size, and takes three. */
export function drawWelcomeCard(canvas: HTMLCanvasElement, d: WelcomeData, img: WelcomeImages) {
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const t = readTokens()
  const css = getComputedStyle(document.documentElement)
  const v = (name: string) => css.getPropertyValue(name).trim()
  const ink = v('--pass-ink')
  const W = CARD_W
  const H = CARD_H
  const P = 68 // about 22px on a phone
  // The card shows at about a third of its size on a phone: LABEL lands at 14px there, SMALL at 16px.
  const LABEL = 44
  const SMALL = 50
  const LARGE = 58 // name and date: the most that fits both on one line
  const NUMBER = 92
  const heavy = (px: number) => `800 ${px}px ${t.display}`
  const plain = (px: number) => `600 ${px}px ${t.body}`
  // Figures are in the body font: the dot face cannot be read at these sizes on a phone.
  const digitWidth = () => Math.max(...Array.from('0123456789', (c) => ctx.measureText(c).width))
  /** Writes (or, with no `at`, only measures) `s` with every digit in an equal cell: canvas has no tabular-nums. */
  const figures = (s: string, px: number, at?: { x: number; y: number; gap?: number }) => {
    ctx.save()
    ctx.font = heavy(px)
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    const cell = digitWidth()
    let w = 0
    for (const c of s) {
      const cw = /\d/.test(c) ? cell : ctx.measureText(c).width
      if (at) ctx.fillText(c, at.x + w + cw / 2, at.y)
      w += cw + (at?.gap ?? 0)
    }
    ctx.restore()
    return w
  }
  const write = (s: string, x: number, y: number, font: string, align: CanvasTextAlign = 'left', alpha = 1) =>
    text(ctx, s, x, y, { font, color: ink, align, alpha })

  ctx.clearRect(0, 0, W, H)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(0, 0, W, H, 74) // 24px on a phone
  ctx.clip()
  ctx.fillStyle = v(cardColour(d.id))
  ctx.fillRect(0, 0, W, H)
  // The only decoration: large arcs, each a few percent darker than the one around it.
  ctx.fillStyle = ink
  ctx.globalAlpha = 0.045
  for (const r of ARCS.radii) {
    ctx.beginPath()
    ctx.arc(ARCS.cx, ARCS.cy, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  // A running plan past its date reads as expired, whatever the row still says.
  const state = d.status === 'ACTIVE' && d.end && d.end < new Date(Date.now() + 19_800_000).toISOString().slice(0, 10) ? 'EXPIRED' : d.status
  const status = state && state !== 'ACTIVE' ? (STATUS[state] ?? state) : null

  // Top right: the photo if there is one, and the status when the plan is not running.
  let right = W - P
  if (img.photo) {
    const size = 116
    const s = Math.max(size / img.photo.width, size / img.photo.height)
    ctx.save()
    ctx.beginPath()
    ctx.arc(right - size / 2, P + size / 2, size / 2, 0, Math.PI * 2)
    ctx.clip()
    ctx.drawImage(img.photo, right - size / 2 - (img.photo.width * s) / 2, P + size / 2 - (img.photo.height * s) / 2, img.photo.width * s, img.photo.height * s)
    ctx.restore()
    right -= size + 28
  }
  if (status) {
    write(status, right, P + 42, heavy(SMALL), 'right')
    ctx.font = heavy(SMALL)
    right -= ctx.measureText(status).width + 28
  }

  // Top left: the gym, with the plan under it, one line each.
  const logo = 100
  if (img.gym) drawLogo(ctx, img.gym, P, P - 2, logo, ink, img.own)
  const gx = img.gym ? P + logo + 24 : P
  ctx.font = heavy(SMALL)
  write(clip(ctx, d.gym?.trim() || 'Gym', right - gx), gx, P + 40, heavy(SMALL))
  ctx.font = plain(LABEL)
  write(clip(ctx, d.plan?.trim() || 'No plan yet', right - gx), gx, P + 94, plain(LABEL), 'left', 0.8)

  // Middle: the member number, spaced out like a card number.
  if (d.memberNo) figures(`No. ${String(d.memberNo).padStart(4, '0')}`, NUMBER, { x: P, y: 326, gap: 6 })

  // Bottom: the name at the left and the date at the right, on one baseline.
  const name = d.name?.trim() || 'Member'
  const end = day(d.end)
  const base = H - P
  const fitName = (px: number, dateW: number, maxLines: number) => {
    ctx.font = heavy(px)
    const width = W - 2 * P - (dateW ? dateW + 36 : 0)
    const rows = wrap(ctx, name, width)
    const whole = name.split(/\s+/).every((word) => ctx.measureText(word).width <= width)
    return rows.length <= maxLines && whole ? { px, rows, width } : null
  }
  const dateWidth = (px: number) => (end ? figures(end, px) : 0)
  let datePx = LARGE
  let fitted = fitName(LARGE, dateWidth(LARGE), 2)
  for (const px of [SMALL, LABEL]) {
    if (fitted) break
    datePx = SMALL
    fitted = fitName(px, dateWidth(SMALL), 3)
  }
  if (!fitted) {
    ctx.font = heavy(LABEL)
    const width = W - 2 * P - (end ? dateWidth(SMALL) + 36 : 0)
    const rows = wrap(ctx, name, width)
    fitted = { px: LABEL, width, rows: rows.length > 3 ? [...rows.slice(0, 2), clip(ctx, rows.slice(2).join(' '), width)] : rows }
  }
  const step = Math.round(fitted.px * 1.12)
  const first = base - (fitted.rows.length - 1) * step
  fitted.rows.forEach((row, i) => write(row, P, first + i * step, heavy(fitted!.px)))
  write('Member', P, first - fitted.px, plain(LABEL), 'left', 0.78)
  if (end) {
    figures(end, datePx, { x: W - P - dateWidth(datePx), y: base })
    write('Valid till', W - P - dateWidth(datePx), base - datePx, plain(LABEL), 'left', 0.78)
  }
  ctx.restore()
}

/** The message sent with the card. */
export const welcomeText = (d: WelcomeData) => {
  const name = d.name?.trim() || 'there'
  const gym = d.gym?.trim() || 'the gym'
  // Only a running or coming plan is worth announcing.
  const current = d.status === 'ACTIVE' || d.status === 'SCHEDULED'
  const plan = current ? d.plan?.trim() : null
  const end = current ? day(d.end) : null
  return `Welcome to ${gym}, ${name}! Your membership card is attached.${plan ? ` Plan: ${plan}` : ''}${end ? `, valid till ${end}` : ''}${plan || end ? '.' : ''}`
}
