import { drawMarkr } from '@/lib/brand'
import { fit, text } from '@/features/member/card/drawCard'
import { cropRect, type View } from './crop'
import type { Figure } from './figures'

// The shared picture, drawn on a canvas: the same pixels are the preview and the file.
// One picture, one number, the gym's icon and markr. Nothing else goes on it.
// Flat fills only, in colours that do not follow the light or dark app; --accent turns lavender in yoga mode.

export type Size = 'story' | 'post'
export type Which = 'before' | 'now'
export type Photo = { img: CanvasImageSource; width: number; height: number; view: View }
export type Journey = {
  icon: HTMLImageElement | null
  /** The one number on the picture. */
  figure: Figure | null
  photos: Partial<Record<Which, Photo>>
}
export type Frame = { which: Which; x: number; y: number; w: number; h: number }

export const WIDTH = 1080
// A story keeps its top 250 and bottom 340 px clear: the apps lay their own buttons there.
export const SIZES: Record<Size, { h: number; top: number; bottom: number }> = {
  story: { h: 1920, top: 250, bottom: 1580 },
  post: { h: 1350, top: 64, bottom: 1286 },
}
const M = 64
const INNER = WIDTH - 2 * M
const ICON = 168

type Ink = { black: string; white: string; ink: string; accent: string; body: string; dot: string }
type Pen = { ctx: CanvasRenderingContext2D; c: Ink; h: number; top: number; bottom: number; frames: Frame[] }

function colours(): Ink {
  const css = getComputedStyle(document.documentElement)
  const v = (n: string) => css.getPropertyValue(n).trim()
  return { black: v('--tabs-bg'), white: v('--status-fg'), ink: v('--occ-fg'), accent: v('--accent'), body: v('--font-body'), dot: v('--font-dot') }
}

const heavy = (p: Pen, px: number) => `900 ${px}px ${p.c.body}`
const dots = (p: Pen, px: number) => `900 ${px}px ${p.c.dot}`

function disc(p: Pen, x: number, y: number, r: number, fill: string, alpha = 1) {
  p.ctx.save()
  p.ctx.globalAlpha = alpha
  p.ctx.fillStyle = fill
  p.ctx.beginPath()
  p.ctx.arc(x, y, r, 0, Math.PI * 2)
  p.ctx.fill()
  p.ctx.restore()
}
const widthOf = (p: Pen, s: string, font: string) => {
  p.ctx.font = font
  return p.ctx.measureText(s).width
}

/** What the number is called. A lift goes by its exercise, without the reps; one too long to fit is "best lift". */
const namesOf = (f: Figure) => (f.key === 'lift' ? [f.label.split(',')[0], 'Best lift'] : [f.label])

/** The first name that fits whole in `max` lines, at the largest size it can take. */
function wordsFit(p: Pen, names: string[], maxW: number, max: number, size: number, min: number) {
  for (const name of names) {
    for (let px = size; px >= min; px -= 2) {
      const rows: string[] = []
      for (const word of name.split(' ')) {
        const joined = rows.length ? `${rows[rows.length - 1]} ${word}` : word
        if (rows.length && widthOf(p, joined, heavy(p, px)) <= maxW) rows[rows.length - 1] = joined
        else rows.push(word)
      }
      if (rows.length <= max && rows.every((r) => widthOf(p, r, heavy(p, px)) <= maxW)) return { px, rows }
    }
  }
  return { px: min, rows: [names[names.length - 1]] }
}

/** The gym's icon in a circle, on black or white, whichever it shows on. */
function gymIcon(p: Pen, icon: HTMLImageElement | null, x: number, y: number) {
  if (!icon) return
  const probe = document.createElement('canvas')
  probe.width = probe.height = 24
  const q = probe.getContext('2d', { willReadFrequently: true })!
  q.drawImage(icon, 0, 0, 24, 24)
  const px = q.getImageData(0, 0, 24, 24).data
  let sum = 0
  let n = 0
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 128) { sum += px[i] * 0.3 + px[i + 1] * 0.6 + px[i + 2] * 0.1; n++ }
  const r = ICON / 2
  // An icon that is already a filled circle or square covers the whole disc; a cut-out one sits inside it.
  const filled = n > 24 * 24 * 0.74
  p.ctx.save()
  p.ctx.beginPath()
  p.ctx.arc(x + r, y + r, r, 0, Math.PI * 2)
  p.ctx.clip()
  p.ctx.fillStyle = filled || sum / Math.max(1, n) > 150 ? p.c.black : p.c.white
  p.ctx.fillRect(x, y, ICON, ICON)
  const k = (filled ? Math.max : Math.min)(ICON / icon.width, ICON / icon.height) * (filled ? 1 : 0.8)
  p.ctx.imageSmoothingQuality = 'high'
  p.ctx.drawImage(icon, x + r - (icon.width * k) / 2, y + r - (icon.height * k) / 2, icon.width * k, icon.height * k)
  p.ctx.restore()
}

/** The number with its unit and name, centred in a circle of radius `r`. */
function inCircle(p: Pen, f: Figure, x: number, y: number, r: number, color: string) {
  const size = fit(p.ctx, f.value, r * 1.5, Math.round(r * 0.95), (n) => dots(p, n), 84)
  // Read as one phrase: "12 weeks", "14 day streak", "100 kg deadlift".
  const names = f.key === 'since' || f.key === 'weight' ? [f.unit] : namesOf(f).map((n) => `${f.unit} ${n.toLowerCase()}`.trim())
  const label = wordsFit(p, names, r * 1.36, 2, Math.round(r * 0.26), 36)
  const step = label.px * 1.08
  const tall = size * 0.7 + label.px * 0.5 + label.rows.length * step
  const base = y - tall / 2 + size * 0.7
  text(p.ctx, f.value, x, base, { font: dots(p, size), color, align: 'center' })
  label.rows.forEach((s, i) => text(p.ctx, s, x, base + label.px * 0.5 + label.px * 0.8 + i * step, { font: heavy(p, label.px), color, align: 'center' }))
}

/** The photos fill the picture. One dot holds the number: on the seam between two, it is what lies between them. */
function photos(p: Pen, d: Journey, have: Which[]) {
  const two = have.length === 2
  const w = two ? WIDTH / 2 : WIDTH
  have.forEach((which, i) => {
    const ph = d.photos[which]!
    const f: Frame = { which, x: i * w, y: 0, w, h: p.h }
    const c = cropRect(ph.width, ph.height, f.w, f.h, ph.view)
    p.ctx.imageSmoothingQuality = 'high'
    p.ctx.drawImage(ph.img, c.sx, c.sy, c.sw, c.sh, f.x, f.y, f.w, f.h)
    p.frames.push(f)
  })
  // A black belt low on the picture, clear of faces: the icon in its left end, markr. in its right, the dot rising from it.
  const y = p.bottom - ICON
  p.ctx.fillStyle = p.c.black
  p.ctx.beginPath()
  p.ctx.roundRect(M, y, INNER, ICON, ICON / 2)
  p.ctx.fill()
  gymIcon(p, d.icon, M, y)
  drawMarkr(p.ctx, WIDTH - M - 40, y + ICON / 2 + 26, 84, 'right', p.c.white)
  if (d.figure) {
    disc(p, WIDTH / 2, y - 60, 200, p.c.accent)
    inCircle(p, d.figure, WIDTH / 2, y - 60, 200, p.c.ink)
  }
}

/** Columns that give `n` marks the largest circles in the space. */
export function grid(n: number, w: number, h: number) {
  let best = { cols: 1, cell: 0 }
  for (let cols = 1; cols <= n; cols++) {
    const cell = Math.min(w / cols, h / Math.ceil(n / cols))
    if (cell > best.cell) best = { cols, cell }
  }
  return best
}

/** Every visit, day or week is one mark, with an empty one for the next. */
function marks(p: Pen, f: Figure | null) {
  const n = Number(f?.value ?? 0)
  const size = 176
  if (f) text(p.ctx, f.value, M, p.bottom, { font: dots(p, size), color: p.c.white })
  const x = f ? M + widthOf(p, f.value, dots(p, size)) + 24 : M
  const { px, rows } = wordsFit(p, [!f ? 'Day one' : f.key === 'since' ? f.unit : f.label], WIDTH - M - x, 1, f ? 80 : 144, 40)
  text(p.ctx, rows[0], x, p.bottom, { font: heavy(p, px), color: p.c.white, spacing: -1 })
  const y0 = p.top + ICON + 48
  const y1 = p.bottom - size * 0.72 - 56
  const { cols, cell } = grid(n + 1, INNER, y1 - y0)
  const r = cell * 0.46
  // Out to both margins, so the marks line up with the icon and the number.
  const gap = cols > 1 ? (INNER - 2 * r) / (cols - 1) : 0
  const lines = Math.ceil((n + 1) / cols)
  const down = lines > 1 ? Math.min(gap || cell, (y1 - y0 - 2 * r) / (lines - 1)) : 0
  const from = y1 - 2 * r - down * (lines - 1)
  for (let i = 0; i <= n; i++) {
    const cx = cols > 1 ? M + r + (i % cols) * gap : WIDTH / 2
    const cy = from + r + Math.floor(i / cols) * down
    if (i < n) { disc(p, cx, cy, r, p.c.accent); continue }
    const thick = Math.max(3, r * 0.09)
    p.ctx.strokeStyle = p.c.accent
    p.ctx.lineWidth = thick
    p.ctx.beginPath()
    p.ctx.arc(cx, cy, r - thick / 2, 0, Math.PI * 2)
    p.ctx.stroke()
  }
}

/** A weight plate, seen from the front and larger than the picture. Anything not in kg is a plain disc. */
function plate(p: Pen, f: Figure) {
  const R = 640
  const x = WIDTH / 2
  const y = p.top + ICON + 32 + R // under the icon and markr., and off the bottom of a post
  const kg = f.unit === 'kg'
  disc(p, x, y, R, p.c.accent)
  if (kg) {
    disc(p, x, y, R * 0.93, p.c.ink, 0.1)
    disc(p, x, y, R * 0.89, p.c.accent)
    disc(p, x, y, 76, p.c.black)
  }
  const size = fit(p.ctx, f.value, INNER - 64, 400, (n) => dots(p, n), 120)
  text(p.ctx, f.value, x, kg ? y - 136 : y + size * 0.2, { font: dots(p, size), color: p.c.ink, align: 'center' })
  const label = wordsFit(p, namesOf(f), 800, 1, 88, 48)
  const y2 = y + (kg ? 208 : size * 0.2 + 140)
  text(p.ctx, f.unit, x, y2, { font: heavy(p, 120), color: p.c.ink, align: 'center' })
  text(p.ctx, label.rows[0], x, y2 + 116, { font: heavy(p, label.px), color: p.c.ink, align: 'center' })
}

/** Draws the picture and returns where the photos landed, so a drag on the preview moves the right one. */
export function drawJourney(canvas: HTMLCanvasElement, d: Journey, size: Size): Frame[] {
  const { h, top, bottom } = SIZES[size]
  if (canvas.width !== WIDTH || canvas.height !== h) { canvas.width = WIDTH; canvas.height = h }
  const ctx = canvas.getContext('2d')
  if (!ctx) return []
  const p: Pen = { ctx, c: colours(), h, top, bottom, frames: [] }
  ctx.fillStyle = p.c.black
  ctx.fillRect(0, 0, WIDTH, h)
  const have = (['before', 'now'] as const).filter((w) => d.photos[w])
  const f = d.figure
  if (have.length) {
    photos(p, d, have)
    return p.frames
  }
  if (f?.unit === 'kg' || f?.key === 'lift') plate(p, f)
  else marks(p, f)
  gymIcon(p, d.icon, M, top)
  drawMarkr(ctx, WIDTH - M, top + ICON / 2 + 32, 100, 'right', p.c.white)
  return p.frames
}
