import { drawMarkr } from '@/lib/brand'
import { fit, text } from '@/features/member/card/drawCard'
import { cropRect, type View } from './crop'
import type { Figure } from './figures'
import { ICON_PATHS } from './icons'
import { area, ICON, MARGIN, photoBoxes, SIZES, statBoxes, WIDTH, type Box, type Design, type Size } from './layout'

// The shared picture, drawn on a canvas: the same pixels are the preview, the thumbnail and the file.
// It is made like a screen of the app: rounded flat tiles, ink on pastel, dot figures, bare filled icons, near-black ground.
// The colours do not follow the light or dark app; the orange tile turns lavender in yoga mode.

export type Which = 'before' | 'now'
export type Photo = { img: CanvasImageSource; width: number; height: number; view: View }
export type Day = { day: string; short?: string; state: 'done' | 'today' | 'missed' | 'future' | 'closed' }
export type Journey = {
  design: Design
  icon: HTMLImageElement | null
  /** The member's first name, or nothing. */
  name: string
  /** The picked stats, the first one large. */
  figures: Figure[]
  photos: Partial<Record<Which, Photo>>
  streak: Figure | null
  /** This week's Monday to Friday (yoga: the last three weekends). */
  week: Day[]
}
/** Where a photo is, or is still to be added. */
export type Frame = Box & { which: Which; empty: boolean }

type Ink = { black: string; white: string; ink: string; hero: string; tones: string[]; body: string; dot: string }
type Pen = { ctx: CanvasRenderingContext2D; c: Ink }

function colours(): Ink {
  const css = getComputedStyle(document.documentElement)
  const v = (n: string) => css.getPropertyValue(n).trim()
  const yoga = document.documentElement.dataset?.mode === 'yoga'
  // In yoga the large tile is lavender, so its near twin gives way to white.
  const lilac = yoga ? v('--status-fg') : v('--ref-lilac')
  return {
    black: v('--tabs-bg'), white: v('--status-fg'), ink: v('--occ-fg'), hero: v('--ref-orange'),
    tones: [v('--ref-yellow'), v('--ref-blue'), v('--ref-pink'), lilac, v('--ref-brown')],
    body: v('--font-body'), dot: v('--font-dot'),
  }
}

const body = (p: Pen, px: number, weight = 700) => `${weight} ${px}px ${p.c.body}`
const dots = (p: Pen, px: number) => `900 ${px}px ${p.c.dot}`
const widthOf = (p: Pen, s: string, font: string) => {
  p.ctx.font = font
  return p.ctx.measureText(s).width
}

function fill(p: Pen, b: Box, r: number, color: string) {
  p.ctx.fillStyle = color
  p.ctx.beginPath()
  p.ctx.roundRect(b.x, b.y, b.w, b.h, Math.min(r, b.h / 2, b.w / 2))
  p.ctx.fill()
}

function glyph(p: Pen, name: keyof typeof ICON_PATHS, x: number, y: number, size: number, color: string) {
  if (typeof Path2D === 'undefined') return
  p.ctx.save()
  p.ctx.translate(x, y)
  p.ctx.scale(size / 256, size / 256)
  p.ctx.fillStyle = color
  p.ctx.fill(new Path2D(ICON_PATHS[name]))
  p.ctx.restore()
}

/** The words on up to two lines, at the largest size that holds them whole. A lift too long for that is "Best lift". */
function wrap(p: Pen, names: string[], maxW: number, max: number, size: number, min: number) {
  for (const name of names) {
    for (let px = size; px >= min; px -= 2) {
      const rows: string[] = []
      for (const word of name.split(' ')) {
        const joined = rows.length ? `${rows[rows.length - 1]} ${word}` : word
        if (rows.length && widthOf(p, joined, body(p, px)) <= maxW) rows[rows.length - 1] = joined
        else rows.push(word)
      }
      if (rows.length <= max && rows.every((r) => widthOf(p, r, body(p, px)) <= maxW)) return { px, rows }
    }
  }
  return { px: min, rows: [names[names.length - 1]] }
}
const namesOf = (f: Figure) => (f.kind === 'lift' ? [f.label, 'Best lift'] : [f.label])

/** A figure's size: digits in the dot font, its unit small beside them. */
const unitPx = (px: number) => Math.max(36, Math.round(px * 0.24))
/** `below` puts the unit under the number, so a narrow tile gives the number its whole width. */
function figureWidth(p: Pen, f: Figure, px: number, below = false) {
  const unit = f.unit && !below ? px * 0.06 + 8 + widthOf(p, f.unit, body(p, unitPx(px))) : 0
  return widthOf(p, f.value, dots(p, px)) + unit
}
function sizeFor(p: Pen, f: Figure, s: Shape, cap: number) {
  // A dot figure stands about 0.72 of its size above the baseline.
  let px = Math.min(cap, Math.floor((s.figH - (s.below && f.unit ? 48 : 0)) / 0.72))
  while (px > 40 && figureWidth(p, f, px, s.below) > s.figW) px -= 4
  return px
}
function figure(p: Pen, f: Figure, x: number, base: number, px: number, below = false) {
  const lift = below && f.unit ? 48 : 0
  text(p.ctx, f.value, x, base - lift, { font: dots(p, px), color: p.c.ink })
  if (!f.unit) return
  if (below) text(p.ctx, f.unit, x, base, { font: body(p, 40), color: p.c.ink })
  else text(p.ctx, f.unit, x + widthOf(p, f.value, dots(p, px)) + px * 0.06 + 8, base, { font: body(p, unitPx(px)), color: p.c.ink })
}

type Shape = {
  /** 'row': icon, name and number along one line. 'side': the name beside the icon. 'stack': under it. */
  as: 'row' | 'side' | 'stack'
  pad: number; icon: number; label: number; figW: number; figH: number; below: boolean
}
function shapeOf(p: Pen, b: Box, f: Figure, hero: boolean): Shape {
  if (b.h < 200) {
    const pad = 40
    return { as: 'row', pad, icon: Math.min(64, b.h - 40), label: 48, figW: b.w * 0.42, figH: b.h - 32, below: false }
  }
  const wide = b.w - 80 >= 340
  // A very tall hero leads with a large icon over its name.
  const tall = hero && b.h >= 800
  // A wide tile, or one too short to stack, has its name beside the icon.
  const side = !tall && (b.w - 112 >= 560 || (wide && b.h < 400))
  const big = hero && b.h >= 400
  const pad = tall || big ? 56 : wide ? 40 : 28
  const icon = tall ? Math.min(360, Math.round(b.h * 0.32)) : big ? 88 : wide ? 64 : 56
  const label = tall ? 88 : big ? 64 : wide ? 44 : 40
  const figW = b.w - 2 * pad
  const rows = wrap(p, namesOf(f), side ? figW - icon - 16 : figW, 2, label, 30)
  const words = rows.rows.length * rows.px * 1.1
  const head = side ? Math.max(icon, words) : icon + 12 + words
  return { as: side ? 'side' : 'stack', pad, icon, label, figW, figH: b.h - 2 * pad - head - 16, below: !wide }
}

/** One stat: its icon and name at the top, the number at the foot, as the app's tiles are laid out. */
function tile(p: Pen, b: Box, f: Figure, color: string, hero: boolean, px: number) {
  const s = shapeOf(p, b, f, hero)
  fill(p, b, s.as === 'row' ? 48 : 56, color)
  if (s.as === 'row') {
    const mid = b.y + b.h / 2
    glyph(p, f.kind, b.x + s.pad, mid - s.icon / 2, s.icon, p.c.ink)
    const x = b.x + s.pad + s.icon + 24
    const wide = figureWidth(p, f, px)
    const l = wrap(p, namesOf(f), b.x + b.w - s.pad - wide - 32 - x, b.h >= 112 ? 2 : 1, s.label, 30)
    l.rows.forEach((r, i) => text(p.ctx, r, x, mid + l.px * 0.35 + (i - (l.rows.length - 1) / 2) * l.px * 1.1, { font: body(p, l.px), color: p.c.ink }))
    figure(p, f, b.x + b.w - s.pad - wide, mid + px * 0.36, px)
    return
  }
  const x = b.x + s.pad
  const y = b.y + s.pad
  glyph(p, f.kind, x - s.icon * 0.1, y, s.icon, p.c.ink)
  const beside = s.as === 'side'
  const l = wrap(p, namesOf(f), beside ? s.figW - s.icon - 16 : s.figW, 2, s.label, 30)
  const step = l.px * 1.1
  const first = beside ? y + s.icon / 2 + l.px * 0.35 - (l.rows.length === 2 && step * 2 <= s.icon * 1.6 ? step / 2 : 0) : y + s.icon + 12 + l.px * 0.8
  l.rows.forEach((r, i) => text(p.ctx, r, beside ? x + s.icon + 16 : x, first + i * step, { font: body(p, l.px), color: p.c.ink }))
  figure(p, f, x, b.y + b.h - s.pad, px, s.below)
}

/** The hero and its equals; the equals share one number size. */
function statTiles(p: Pen, boxes: Box[], figures: Figure[], hero: boolean) {
  const rest = hero ? 1 : 0
  const size = (b: Box, f: Figure, big: boolean) => sizeFor(p, f, shapeOf(p, b, f, big), big ? 640 : 224)
  const shared = Math.min(...boxes.slice(rest).map((b, i) => size(b, figures[i + rest], false)))
  boxes.forEach((b, i) => {
    const big = hero && i === 0
    tile(p, b, figures[i], big ? p.c.hero : p.c.tones[(i - rest) % p.c.tones.length], big, big ? size(b, figures[i], true) : shared)
  })
}

// Which ground each logo sits on, worked out once.
const grounds = new WeakMap<HTMLImageElement, { filled: boolean; light: boolean }>()
function groundOf(icon: HTMLImageElement) {
  let g = grounds.get(icon)
  if (g) return g
  const probe = document.createElement('canvas')
  probe.width = probe.height = 24
  const q = probe.getContext('2d', { willReadFrequently: true })!
  q.drawImage(icon, 0, 0, 24, 24)
  const px = q.getImageData(0, 0, 24, 24).data
  let sum = 0
  let n = 0
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 128) { sum += px[i] * 0.3 + px[i + 1] * 0.6 + px[i + 2] * 0.1; n++ }
  // An icon that is already a filled circle or square covers the whole disc; a cut-out one sits inside it.
  g = { filled: n > 24 * 24 * 0.74, light: sum / Math.max(1, n) > 150 }
  grounds.set(icon, g)
  return g
}

/** The gym's icon in a circle, on black or white, whichever it shows on. */
function gymIcon(p: Pen, icon: HTMLImageElement | null, x: number, y: number) {
  if (!icon) return
  const { filled, light } = groundOf(icon)
  const r = ICON / 2
  p.ctx.save()
  p.ctx.beginPath()
  p.ctx.arc(x + r, y + r, r, 0, Math.PI * 2)
  p.ctx.clip()
  p.ctx.fillStyle = filled || light ? p.c.black : p.c.white
  p.ctx.fillRect(x, y, ICON, ICON)
  const k = (filled ? Math.max : Math.min)(ICON / icon.width, ICON / icon.height) * (filled ? 1 : 0.8)
  p.ctx.imageSmoothingQuality = 'high'
  p.ctx.drawImage(icon, x + r - (icon.width * k) / 2, y + r - (icon.height * k) / 2, icon.width * k, icon.height * k)
  p.ctx.restore()
}

/** Gym icon left, first name right, markr. at the foot. Over a photo the words get a black pill. */
function frameLine(p: Pen, d: Journey, size: Size, onPhoto: boolean) {
  const { top, bottom } = SIZES[size]
  gymIcon(p, d.icon, MARGIN, top)
  if (d.name) {
    const px = fit(p.ctx, d.name, 560, 56, (n) => body(p, n, 900), 36)
    const w = Math.min(560, widthOf(p, d.name, body(p, px, 900)))
    const right = WIDTH - MARGIN - (onPhoto ? 32 : 0)
    if (onPhoto) fill(p, { x: right - w - 32, y: top + ICON / 2 - 48, w: w + 64, h: 96 }, 48, p.c.black)
    p.ctx.save()
    p.ctx.font = body(p, px, 900)
    p.ctx.fillStyle = p.c.white
    p.ctx.textAlign = 'right'
    p.ctx.fillText(d.name, right, top + ICON / 2 + px * 0.34, 560)
    p.ctx.restore()
  }
  if (onPhoto) fill(p, { x: WIDTH - MARGIN - 224, y: bottom - 72, w: 224, h: 72 }, 36, p.c.black)
  drawMarkr(p.ctx, WIDTH - MARGIN - (onPhoto ? 32 : 0), bottom - (onPhoto ? 24 : 8), 56, 'right', p.c.white)
}

function photoIn(p: Pen, ph: Photo, b: Box, r: number) {
  const c = cropRect(ph.width, ph.height, b.w, b.h, ph.view)
  p.ctx.save()
  p.ctx.beginPath()
  p.ctx.roundRect(b.x, b.y, b.w, b.h, r)
  p.ctx.clip()
  p.ctx.imageSmoothingQuality = 'high'
  p.ctx.drawImage(ph.img, c.sx, c.sy, c.sw, c.sh, b.x, b.y, b.w, b.h)
  p.ctx.restore()
}

/** A frame still waiting for its photo. */
function emptyFrame(p: Pen, b: Box) {
  // White at a tenth over the black ground, the same in the light and dark app.
  p.ctx.save()
  p.ctx.globalAlpha = 0.12
  fill(p, b, 56, p.c.white)
  p.ctx.restore()
  const size = 128
  const mid = b.y + b.h / 2
  glyph(p, 'photo', b.x + (b.w - size) / 2, mid - size, size, p.c.white)
  text(p.ctx, 'Add photo', b.x + b.w / 2, mid + 80, { font: body(p, 56), color: p.c.white, align: 'center' })
}

/** A small white pill naming a photo, in its lower left corner. */
function pill(p: Pen, words: string, b: Box) {
  const w = widthOf(p, words, body(p, 44)) + 64
  fill(p, { x: b.x + 24, y: b.y + b.h - 104, w, h: 80 }, 40, p.c.white)
  text(p.ctx, words, b.x + 24 + w / 2, b.y + b.h - 49, { font: body(p, 44), color: p.c.ink, align: 'center' })
}

function photoDesign(p: Pen, d: Journey, size: Size): Frame[] {
  const { tiles, frames } = photoBoxes('photo', size, d.figures.length)
  const ph = d.photos.now
  const all = { x: 0, y: 0, w: WIDTH, h: SIZES[size].h }
  if (ph) photoIn(p, ph, all, 0)
  else emptyFrame(p, frames[0])
  statTiles(p, tiles, d.figures, false)
  frameLine(p, d, size, !!ph)
  return [{ ...(ph ? all : frames[0]), which: 'now', empty: !ph }]
}

function compareDesign(p: Pen, d: Journey, size: Size): Frame[] {
  const { tiles, frames } = photoBoxes('compare', size, d.figures.length)
  const out = (['before', 'now'] as const).map((which, i): Frame => {
    const b = frames[i]
    const ph = d.photos[which]
    if (ph) photoIn(p, ph, b, 56)
    else emptyFrame(p, b)
    pill(p, which === 'before' ? 'Before' : 'Now', b)
    return { ...b, which, empty: !ph }
  })
  statTiles(p, tiles, d.figures, false)
  frameLine(p, d, size, false)
  return out
}

/** The streak large, and this week as five round days. */
function streakDesign(p: Pen, d: Journey, size: Size) {
  const a = area(size)
  const f = d.streak
  const weekH = size === 'story' ? 384 : 336
  const top = { ...a, h: a.h - weekH - 24 }
  if (f) {
    tile(p, top, f, p.c.hero, true, sizeFor(p, f, shapeOf(p, top, f, true), 640))
  }
  const b = { ...a, y: a.y + top.h + 24, h: weekH }
  fill(p, b, 56, p.c.tones[0])
  const weekend = d.week.some((x) => x.short)
  glyph(p, 'month', b.x + 50, b.y + 48, 64, p.c.ink)
  text(p.ctx, weekend ? 'Weekend classes' : 'This week', b.x + 132, b.y + 96, { font: body(p, 48), color: p.c.ink })
  const inner = b.w - 96
  const slot = inner / Math.max(1, d.week.length)
  const r = Math.min(72, slot / 2 - 8)
  const y = b.y + b.h - 136 - r + 16
  d.week.forEach((day, i) => {
    const x = b.x + 48 + slot * (i + 0.5)
    const done = day.state === 'done'
    p.ctx.save()
    p.ctx.beginPath()
    p.ctx.arc(x, y, done ? r : r - 5, 0, Math.PI * 2)
    if (done) {
      p.ctx.fillStyle = p.c.ink
      p.ctx.fill()
    } else {
      p.ctx.strokeStyle = p.c.ink
      p.ctx.lineWidth = 10
      p.ctx.globalAlpha = day.state === 'today' ? 1 : 0.3
      p.ctx.stroke()
    }
    p.ctx.restore()
    text(p.ctx, day.short ?? day.day.charAt(0), x, b.y + b.h - 40, { font: body(p, 48), color: p.c.ink, align: 'center' })
  })
  frameLine(p, d, size, false)
}

function statsDesign(p: Pen, d: Journey, size: Size) {
  const a = area(size)
  if (d.figures.length) statTiles(p, statBoxes(d.figures.length, a), d.figures, true)
  else {
    fill(p, a, 56, p.c.hero)
    text(p.ctx, 'Day one', a.x + a.w / 2, a.y + a.h / 2 + 48, { font: body(p, 144, 900), color: p.c.ink, align: 'center' })
  }
  frameLine(p, d, size, false)
}

/** Draws the picture, `scale` of its full size, and returns where the photos are in full-size pixels. */
export function drawJourney(canvas: HTMLCanvasElement, d: Journey, size: Size, scale = 1): Frame[] {
  const { h } = SIZES[size]
  const [cw, ch] = [Math.round(WIDTH * scale), Math.round(h * scale)]
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch }
  const ctx = canvas.getContext('2d')
  if (!ctx) return []
  const p: Pen = { ctx, c: colours() }
  ctx.save()
  ctx.scale(scale, scale)
  ctx.fillStyle = p.c.black
  ctx.fillRect(0, 0, WIDTH, h)
  let frames: Frame[] = []
  if (d.design === 'photo') frames = photoDesign(p, d, size)
  else if (d.design === 'compare') frames = compareDesign(p, d, size)
  else if (d.design === 'streak') streakDesign(p, d, size)
  else statsDesign(p, d, size)
  ctx.restore()
  return frames
}
