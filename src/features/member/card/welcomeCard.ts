import { drawMarkr } from '@/lib/brand'
import { formatDate } from '@/lib/format'
import { cardColour } from './cardColour'
import { CARD_H, CARD_W, loadCardFonts, readTokens, text } from './drawCard'
import { sinceText } from './member-since'

// The member's gym card, laid out like a bank card: one flat pastel, large arcs from the bottom right, ink text.
// The gym's icon (its name only when there is no icon), plan, name, member number, gender, validity, and the markr. mark top right, on the first line with them. No photo, no contact details.
// The same picture is the member's own card and the welcome card staff send.

export type WelcomeData = {
  id: string // the user id: gives the card its colour until the member picks one
  colour?: string | null // the colour they picked
  name: string | null
  gender?: string | null // as shown: "Female"
  memberNo: number | string | null // the fingerprint number
  plan: string | null
  end: string | null // yyyy-mm-dd
  status: string | null // subscription status
  gym: string | null
  since?: string | null // yyyy-mm-dd, see memberSince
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
export type WelcomeImages = { gym: HTMLImageElement | null; own: boolean }

/** Fonts and the gym's logo, before the first draw. A logo that will not load is left out. */
export async function loadWelcomeAssets(gymLogo?: string | null): Promise<WelcomeImages> {
  const [, logo] = await Promise.all([loadCardFonts(), gymLogo ? loadImage(gymLogo) : null])
  return { gym: logo, own: true }
}

/** The gym's logo on the pastel card. A logo with a solid background fills a circle.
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
    ctx.beginPath()
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2)
    ctx.clip()
    const side = Math.min(img.width, img.height)
    ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, x, y, size, size)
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

/** The name is the one big line; gym, plan, number, gender and date are one smaller size, with small labels.
 *  `preview` is the pixel width of a small copy: the small text, which cannot be read there, is drawn as bars. */
export function drawWelcomeCard(canvas: HTMLCanvasElement, d: WelcomeData, img: WelcomeImages, preview?: number) {
  canvas.width = preview ?? CARD_W
  canvas.height = Math.round((canvas.width * CARD_H) / CARD_W)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(canvas.width / CARD_W, canvas.height / CARD_H)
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
  const NAME = 92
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
  /** A preview's stand-in for a line of small text. */
  const bar = (x: number, y: number, w: number, alpha = 1) => {
    ctx.save()
    ctx.globalAlpha = alpha * 0.55
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.roundRect(x, y - 34, w, 34, 17)
    ctx.fill()
    ctx.restore()
  }
  const write = (s: string, x: number, y: number, font: string, align: CanvasTextAlign = 'left', alpha = 1) => {
    if (!preview) return text(ctx, s, x, y, { font, color: ink, align, alpha })
    ctx.font = font
    const w = ctx.measureText(s).width
    bar(align === 'right' ? x - w : x, y, w, alpha)
  }

  ctx.clearRect(0, 0, W, H)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(0, 0, W, H, 74) // 24px on a phone
  ctx.clip()
  ctx.fillStyle = v(cardColour(d.id, d.colour))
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

  // The header reads as one line: the gym's icon, the plan (the gym's name when there is no icon) and the markr. wordmark,
  // both texts on one baseline. The status, when the plan is not running, takes the second line under the wordmark.
  const MARK = 52 // the dot face's "k" (0.70 em) then stands as tall as the capitals of SMALL (0.74 em)
  const LINE = 54
  const logo = 132
  const gx = img.gym ? P + logo + 24 : P
  const plan = d.plan?.trim() || 'No plan yet'
  // Drawn off the card, only for its width: the room for the text beside it depends on it.
  let markWidth = drawMarkr(ctx, 0, -MARK, MARK, 'left', ink)
  if (status) {
    ctx.font = heavy(LABEL)
    markWidth = Math.max(markWidth, ctx.measureText(status).width)
  }
  const right = W - P - markWidth - 28
  ctx.font = heavy(SMALL)
  const cap = ctx.measureText('H').actualBoundingBoxAscent
  // Beside the icon the plan takes two lines before anything is cut.
  const all = img.gym ? wrap(ctx, plan, right - gx) : [clip(ctx, d.gym?.trim() || 'Gym', right - gx)]
  const lines = all.length > 2 ? [all[0], clip(ctx, all.slice(1).join(' '), right - gx)] : all
  // Beside the icon, the one or two lines are centred on it.
  const y = img.gym ? Math.round(P - 2 + logo / 2 + (cap - (lines.length > 1 || status ? LINE : 0)) / 2) : P + 40

  if (img.gym) drawLogo(ctx, img.gym, P, P - 2, logo, ink, img.own)
  lines.forEach((l, i) => write(l, gx, y + i * LINE, heavy(SMALL)))
  if (!img.gym) {
    ctx.font = plain(LABEL)
    write(clip(ctx, plan, right - gx), gx, y + LINE, plain(LABEL), 'left', 0.8)
  }
  if (preview) bar(W - P - markWidth, y, markWidth)
  else drawMarkr(ctx, W - P, y, MARK, 'right', ink)
  if (status) write(status, W - P, y + LINE, heavy(LABEL), 'right')

  // Middle: the name, the one big line. It steps down a size, then takes two lines, before anything is cut.
  const name = d.name?.trim() || 'Member'
  const wide = W - 2 * P
  const rowsAt = (px: number) => { ctx.font = heavy(px); return wrap(ctx, name, wide) }
  const px = [NAME, 80, 70].find((n) => rowsAt(n).length === 1) ?? 64
  let rows = rowsAt(px)
  if (rows.length > 2) rows = [rows[0], clip(ctx, rows.slice(1).join(' '), wide)]
  const step = Math.round(px * 1.12)
  // The name reads even in a preview, so it stays text there.
  rows.forEach((row, i) => text(ctx, row, P, 336 - ((rows.length - 1) * step) / 2 + i * step, { font: heavy(px), color: ink }))
  if (d.since) write(`Member since ${sinceText(d.since)}`, P, 336 + ((rows.length - 1) * step) / 2 + 62, plain(LABEL), 'left', 0.8)

  // Bottom: member number, gender and date, each under its small label, on one baseline.
  const base = H - P
  const facts: { label: string; value: string }[] = []
  if (d.memberNo) facts.push({ label: 'ID', value: String(d.memberNo) })
  if (d.gender) facts.push({ label: 'Gender', value: d.gender })
  const end = day(d.end)
  let x = P
  for (const f of facts) {
    write(f.label, x, base - SMALL - 8, plain(LABEL), 'left', 0.78)
    if (preview) bar(x, base, figures(f.value, SMALL))
    else figures(f.value, SMALL, { x, y: base })
    ctx.font = plain(LABEL)
    x += Math.max(figures(f.value, SMALL), ctx.measureText(f.label).width) + 56
  }
  if (end) {
    const left = W - P - figures(end, SMALL)
    write('Valid till', left, base - SMALL - 8, plain(LABEL), 'left', 0.78)
    if (preview) bar(left, base, W - P - left)
    else figures(end, SMALL, { x: left, y: base })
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
