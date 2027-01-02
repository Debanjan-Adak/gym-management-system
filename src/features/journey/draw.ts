import { drawMarkr } from '@/lib/brand'
import { text } from '@/features/member/card/drawCard'
import { cropRect, type View } from './crop'
import type { Figure } from './figures'
import { ICON_INK, ICON_PATHS } from './icons'
import { area, GAP, GROUP, ICON, isWide, MARGIN, photoBoxes, SIZES, statBoxes, type Box, type Design, type Size } from './layout'

// The shared picture, drawn on a canvas: the same pixels are the preview, the thumbnail and the file.
// It is made like a screen of the app: rounded flat tiles, ink on pastel, dot figures, bare filled icons, near-black ground.
// Every figure reads the same way: its icon and name on one line, the number under them, all from one left edge.
// In the photo designs the figures stand open in white, large, with air around them, over or beside the photo.
// The colours do not follow the light or dark app; the orange tile turns lavender in yoga mode.

export type Which = 'before' | 'now'
export type Photo = { img: CanvasImageSource; width: number; height: number; view: View }
export type Day = { day: string; short?: string; state: 'done' | 'today' | 'missed' | 'future' | 'closed' }
export type Journey = {
  design: Design
  icon: HTMLImageElement | null
  /** The gym's name, or nothing. */
  gym: string
  /** The member's first name, or nothing. */
  name: string
  /** The picked stats, the first one large. */
  figures: Figure[]
  photos: Partial<Record<Which, Photo>>
  streak: Figure | null
  /** This week's Monday to Friday (yoga: the last three weekends). */
  week: Day[]
}
/** Where a photo is on the picture. */
export type Frame = Box & { which: Which }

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

/** Inside a tile: from its edge to the ink, and from the name to the number. */
const PAD = 48
const UNDER = 24
const RADIUS = 56
/** The two name sizes: the large figure's and everyone else's. */
const LEAD = 64
const NAME = 44

/** A figure's size: digits in the dot font, its unit small beside them. */
const unitPx = (px: number) => Math.max(36, Math.round(px * 0.2))
const unitGap = (px: number) => px * 0.04 + 8
function figureWidth(p: Pen, f: Figure, px: number) {
  return widthOf(p, f.value, dots(p, px)) + (f.unit ? unitGap(px) + widthOf(p, f.unit, body(p, unitPx(px))) : 0)
}
/** The largest size up to `cap` at which the figure fits `w` by `h`. A dot figure stands about 0.72 of its size above the baseline. */
function sizeFor(p: Pen, f: Figure, w: number, h: number, cap: number) {
  let px = Math.min(cap, Math.floor(h / 0.72))
  while (px > 40 && figureWidth(p, f, px) > w) px -= 4
  return px
}
/** The number with its ink starting at `x`, its unit on the same baseline. */
function figure(p: Pen, f: Figure, x: number, base: number, px: number, color = p.c.ink) {
  p.ctx.font = dots(p, px)
  const m = p.ctx.measureText(f.value)
  const at = x + (m.actualBoundingBoxLeft ?? 0)
  text(p.ctx, f.value, at, base, { font: dots(p, px), color })
  if (f.unit) text(p.ctx, f.unit, at + m.width + unitGap(px), base, { font: body(p, unitPx(px)), color })
}

const iconPx = (px: number) => Math.round(px * 1.25)
/** The name's lines beside a `px` icon, and the height they take from the top of the capitals. */
function headOf(p: Pen, f: Figure, w: number, px: number, max = 2) {
  const l = wrap(p, namesOf(f), w - iconPx(px) - 16, max, px, 30)
  return { ...l, h: Math.round(l.px * (0.74 + (l.rows.length - 1) * 1.15)) }
}
/** Icon and name: the icon's ink starts at `x` and sits level with the first line, whose capitals start at `y`. */
function head(p: Pen, name: keyof typeof ICON_PATHS, l: { px: number; rows: string[] }, x: number, y: number, color: string, mark = color) {
  const size = iconPx(l.px)
  const [from, to] = ICON_INK[name]
  glyph(p, name, x - (from / 256) * size, y + l.px * 0.37 - size / 2, size, mark)
  const words = x + ((to - from) / 256) * size + 20
  l.rows.forEach((r, i) => text(p.ctx, r, words, y + l.px * (0.74 + i * 1.15), { font: body(p, l.px), color }))
}

type Shape = { row: boolean; pad: number; l: ReturnType<typeof headOf>; figW: number; figH: number }
function shapeOf(p: Pen, b: Box, f: Figure, hero: boolean): Shape {
  // A small tile gives its room to the number, not to the padding.
  const low = b.h < 240
  const pad = b.w < 400 || (!low && b.h < 320) ? 32 : PAD
  const inner = b.w - 2 * pad
  // A low tile is one line: name on the left, number on the right.
  if (low) {
    const figW = inner * 0.42
    return { row: true, pad, l: headOf(p, f, inner - figW - 24, NAME, b.h >= 120 ? 2 : 1), figW, figH: b.h - 40 }
  }
  const l = headOf(p, f, inner, hero && b.h >= 400 ? LEAD : NAME)
  return { row: false, pad, l, figW: inner, figH: b.h - 2 * pad - l.h - UNDER }
}

/** One stat: its icon and name at the top, the number at the foot, as the app's tiles are laid out. */
function tile(p: Pen, b: Box, f: Figure, color: string, s: Shape, px: number) {
  fill(p, b, RADIUS, color)
  const x = b.x + s.pad
  if (s.row) {
    const mid = b.y + b.h / 2
    head(p, f.kind, s.l, x, mid - s.l.h / 2, p.c.ink)
    figure(p, f, b.x + b.w - s.pad - figureWidth(p, f, px), mid + px * 0.36, px)
    return
  }
  head(p, f.kind, s.l, x, b.y + s.pad, p.c.ink)
  figure(p, f, x, b.y + b.h - s.pad, px)
}

/** The hero and its equals; the equals share one number size, well under the hero's. */
function statTiles(p: Pen, boxes: Box[], figures: Figure[]) {
  const shapes = boxes.map((b, i) => shapeOf(p, b, figures[i], i === 0))
  const size = (i: number, cap: number) => sizeFor(p, figures[i], shapes[i].figW, shapes[i].figH, cap)
  const lead = size(0, 900)
  const shared = Math.min(...boxes.slice(1).map((_, i) => size(i + 1, Math.min(224, Math.round(lead * 0.6)))))
  boxes.forEach((b, i) => tile(p, b, figures[i], i ? p.c.tones[(i - 1) % p.c.tones.length] : p.c.hero, shapes[i], i ? shared : lead))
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

/** `s` with its end cut to an ellipsis until it fits. */
function clip(p: Pen, s: string, maxW: number, font: string) {
  if (widthOf(p, s, font) <= maxW) return s
  let cut = s
  while (cut && widthOf(p, `${cut}…`, font) > maxW) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}…`
}

/** The gym's name on up to two lines: the largest size that holds it whole, else the smallest with an ellipsis. */
function nameRows(p: Pen, name: string, maxW: number) {
  for (let px = 52; ; px -= 4) {
    const font = body(p, px, 900)
    const rows: string[] = []
    for (const word of name.split(/\s+/)) {
      const joined = rows.length ? `${rows[rows.length - 1]} ${word}` : word
      if (rows.length && widthOf(p, joined, font) <= maxW) rows[rows.length - 1] = joined
      else rows.push(word)
    }
    if (rows.length <= 2 && rows.every((r) => widthOf(p, r, font) <= maxW)) return { px, rows }
    if (px <= 40) {
      const two = rows.length > 2 ? [rows[0], rows.slice(1).join(' ')] : rows
      return { px, rows: two.map((r) => clip(p, r, maxW, font)) }
    }
  }
}

/** Gym icon and name with the member's first name under it, ending by `right`. */
function header(p: Pen, d: Journey, size: Size, right: number) {
  const { top } = SIZES[size]
  gymIcon(p, d.icon, MARGIN, top)
  const x = MARGIN + (d.icon ? ICON + 24 : 0)
  const main = d.gym || d.name
  if (!main) return
  const sub = d.gym ? d.name : ''
  const { px, rows } = nameRows(p, main, right - x)
  const step = px * 1.15
  // Centred on the icon by what is seen: from the first capitals to the last baseline.
  const first = top + (ICON - px * 0.72 - (rows.length - 1) * step - (sub ? 52 : 0)) / 2 + px * 0.72
  rows.forEach((r, i) => text(p.ctx, r, x, first + i * step, { font: body(p, px, 900), color: p.c.white }))
  if (sub) text(p.ctx, clip(p, sub, right - x, body(p, 36, 500)), x, first + (rows.length - 1) * step + 52, { font: body(p, 36, 500), color: p.c.white })
}

/** markr. at the foot: in the right corner, or under the words when a photo has the right side. */
function wordmark(p: Pen, size: Size, left = false) {
  const { w, bottom } = SIZES[size]
  drawMarkr(p.ctx, left ? MARGIN : w - MARGIN, bottom, 64, left ? 'left' : 'right', p.c.white)
}

/** The header across the whole picture and markr. at the foot, for the pictures without photos. */
function frameLine(p: Pen, d: Journey, size: Size) {
  header(p, d, size, SIZES[size].w - MARGIN)
  wordmark(p, size)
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

/** A small white pill naming a photo, from `x`, or ending there. */
const PILL = 80
function pill(p: Pen, words: string, x: number, y: number, end = false) {
  const w = widthOf(p, words, body(p, 44)) + 64
  const left = end ? x - w : x
  fill(p, { x: left, y, w, h: PILL }, PILL / 2, p.c.white)
  text(p.ctx, words, left + w / 2, y + 55, { font: body(p, 44), color: p.c.ink, align: 'center' })
}

/** Large open figures: the first one huge, the rest side by side under it. A low or very wide box has the rest beside the first: one of them, or two stacked. */
function openFigures(p: Pen, b: Box, figures: Figure[], anchor: 'foot' | 'middle', cap: number, color: string) {
  const [first, ...others] = figures
  const n = others.length
  const low = b.h < 500
  const stacked = n > 0 && (b.w > 1200 || (low && n > 1))
  const line = n === 1 && !stacked && low
  const heroW = stacked ? Math.round(b.w * (low ? 0.46 : 0.55)) : line ? Math.round(b.w * 0.55) : b.w
  const colW = stacked ? b.w - heroW - GROUP : line ? (b.w - heroW - GROUP * n) / n : (b.w - GROUP * (n - 1)) / n
  // The others share one name height and one number size, so their lines match across.
  const heads = others.map((f) => headOf(p, f, colW, NAME))
  const words = Math.max(0, ...heads.map((l) => l.h))
  const room = stacked ? (b.h - GROUP * (n - 1)) / n - words - UNDER : b.h - words - UNDER
  const px = Math.min(...others.map((f) => sizeFor(p, f, colW, room, Math.round(cap * 0.4))))
  const each = n ? words + UNDER + Math.ceil(px * 0.72) : 0
  const restH = stacked ? each * n + GROUP * (n - 1) : each
  const under = n && !stacked && !line ? restH + GROUP : 0
  const l = headOf(p, first, heroW, LEAD)
  const big = sizeFor(p, first, heroW, b.h - under - l.h - UNDER, cap)
  const heroH = l.h + UNDER + Math.ceil(big * 0.72)
  const total = under ? heroH + under : Math.max(heroH, restH)
  const foot = anchor === 'foot' ? b.y + b.h : b.y + Math.round((b.h + total) / 2)
  // Side by side, the large number and the last of the others stand on one baseline.
  const heroFoot = foot - under
  head(p, first.kind, l, b.x, heroFoot - heroH, p.c.white, p.c.hero)
  figure(p, first, b.x, heroFoot, big, color)
  others.forEach((f, i) => {
    const x = stacked ? b.x + heroW + GROUP : b.x + (line ? heroW + GROUP : 0) + i * (colW + GROUP)
    const y = stacked ? foot - restH + i * (each + GROUP) : foot - each
    head(p, f.kind, heads[i], x, y, p.c.white, p.c.hero)
    figure(p, f, x, y + each, px, p.c.white)
  })
}

/** Black fading in or out over a photo, so white words read on any picture. */
function shade(p: Pen, w: number, from: number, to: number, stops: [number, string][]) {
  const g = p.ctx.createLinearGradient(0, from, 0, to)
  stops.forEach(([at, alpha]) => g.addColorStop(at, `${p.c.black}${alpha}`))
  p.ctx.fillStyle = g
  p.ctx.fillRect(0, from, w, to - from)
}

function dayOne(p: Pen, b: Box, color: string) {
  text(p.ctx, 'Day one', b.x + b.w / 2, b.y + b.h / 2 + 48, { font: body(p, 144, 900), color, align: 'center' })
}

/** No photo: the figures alone, huge, are the picture. */
function bare(p: Pen, d: Journey, size: Size) {
  const a = area(size)
  if (d.figures.length) openFigures(p, a, d.figures, 'middle', isWide(size) ? 640 : 720, p.c.hero)
  else dayOne(p, a, p.c.hero)
  frameLine(p, d, size)
}

/** One photo: it fills the picture, or its right side when wide, with the words over or beside it. */
function onePhoto(p: Pen, d: Journey, size: Size, which: Which, ph: Photo): Frame[] {
  const { w, h, top } = SIZES[size]
  const { frames: [frame], words } = photoBoxes(size, 1, d.figures.length)
  const wide = isWide(size)
  // A lone photo in Before and now says which one it is.
  const named = d.design === 'compare'
  photoIn(p, ph, frame, 0)
  if (!wide) {
    // Dark behind the header, and from above the figures to the foot.
    const head = top + ICON + 160
    shade(p, w, 0, head, [[0, 'd9'], [(top + ICON) / head, '99'], [1, '00']])
    shade(p, w, words.y + words.h - (d.figures.length ? 680 : 240), h, [[0, '00'], [0.35, 'b3'], [1, 'f2']])
  }
  if (d.figures.length) openFigures(p, words, d.figures, wide ? 'middle' : 'foot', 400, p.c.white)
  header(p, d, size, wide ? frame.x - MARGIN : w - MARGIN - (named ? 232 : 0))
  wordmark(p, size, wide)
  if (named) pill(p, which === 'before' ? 'Before' : 'Now', wide ? frame.x + 32 : w - MARGIN, wide ? SIZES[size].bottom - PILL : top + (ICON - PILL) / 2, !wide)
  return [{ ...frame, which }]
}

function photoDesign(p: Pen, d: Journey, size: Size): Frame[] {
  const ph = d.photos.now
  if (ph) return onePhoto(p, d, size, 'now', ph)
  bare(p, d, size)
  return []
}

function compareDesign(p: Pen, d: Journey, size: Size): Frame[] {
  const { before, now } = d.photos
  if (!before || !now) {
    if (before) return onePhoto(p, d, size, 'before', before)
    return photoDesign(p, d, size)
  }
  const { frames, words } = photoBoxes(size, 2, d.figures.length)
  const wide = isWide(size)
  const out = (['before', 'now'] as const).map((which, i): Frame => {
    const b = frames[i]
    photoIn(p, i ? now : before, b, RADIUS)
    pill(p, which === 'before' ? 'Before' : 'Now', b.x + 32, b.y + b.h - PILL - 32)
    return { ...b, which }
  })
  if (d.figures.length) openFigures(p, words, d.figures, wide ? 'middle' : 'foot', wide ? 360 : 440, p.c.white)
  header(p, d, size, wide ? frames[0].x - MARGIN : SIZES[size].w - MARGIN)
  wordmark(p, size, wide)
  return out
}

/** The streak large, and this week as five round days. */
function streakDesign(p: Pen, d: Journey, size: Size) {
  const a = area(size)
  const f = d.streak
  const wide = isWide(size)
  // The week under the streak, or beside it when wide.
  const half = (a.w - GAP) / 2
  const weekH = 400
  const top = wide ? { ...a, w: half } : { ...a, h: a.h - weekH - GAP }
  if (f) {
    const s = shapeOf(p, top, f, true)
    tile(p, top, f, p.c.hero, s, sizeFor(p, f, s.figW, s.figH, 900))
  }
  const b = wide ? { ...a, x: a.x + half + GAP, w: half } : { ...a, y: a.y + top.h + GAP, h: weekH }
  fill(p, b, RADIUS, p.c.tones[0])
  const weekend = d.week.some((x) => x.short)
  const title = { px: wide ? LEAD : NAME, rows: [weekend ? 'Weekend classes' : 'This week'] }
  head(p, 'month', title, b.x + PAD, b.y + PAD, p.c.ink)
  const slot = (b.w - 2 * PAD) / Math.max(1, d.week.length)
  const r = Math.min(72, slot / 2 - 8)
  // The days and their letters, centred in what is left under the title.
  const over = PAD + title.px * 0.74
  const y = b.y + over + (b.h - over - PAD - (2 * r + 64)) / 2 + r
  d.week.forEach((day, i) => {
    // The first and last circles touch the padding, level with the title's edge.
    const x = b.x + PAD + r + (d.week.length > 1 ? (i * (b.w - 2 * PAD - 2 * r)) / (d.week.length - 1) : 0)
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
    text(p.ctx, day.short ?? day.day.charAt(0), x, y + r + 64, { font: body(p, NAME), color: p.c.ink, align: 'center' })
  })
  frameLine(p, d, size)
}

function statsDesign(p: Pen, d: Journey, size: Size) {
  const a = area(size)
  if (d.figures.length) statTiles(p, statBoxes(d.figures.length, a), d.figures)
  else {
    fill(p, a, RADIUS, p.c.hero)
    dayOne(p, a, p.c.ink)
  }
  frameLine(p, d, size)
}

/** Draws the picture, `scale` of its full size, and returns where the photos are in full-size pixels. */
export function drawJourney(canvas: HTMLCanvasElement, d: Journey, size: Size, scale = 1): Frame[] {
  const { w, h } = SIZES[size]
  const [cw, ch] = [Math.round(w * scale), Math.round(h * scale)]
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch }
  const ctx = canvas.getContext('2d')
  if (!ctx) return []
  const p: Pen = { ctx, c: colours() }
  ctx.save()
  ctx.scale(scale, scale)
  ctx.fillStyle = p.c.black
  ctx.fillRect(0, 0, w, h)
  let frames: Frame[] = []
  if (d.design === 'photo') frames = photoDesign(p, d, size)
  else if (d.design === 'compare') frames = compareDesign(p, d, size)
  else if (d.design === 'streak') streakDesign(p, d, size)
  else statsDesign(p, d, size)
  ctx.restore()
  return frames
}
