import { drawMarkr } from '@/lib/brand'
import { text } from '@/features/member/card/drawCard'
import { cropRect, type View } from './crop'
import type { Figure } from './figures'
import { ICON_INK, ICON_PATHS } from './icons'
import { area, GROUP, ICON, isWide, MARGIN, photoBoxes, posterBoxes, SIZES, statBoxes, TYPE, type Box, type Design, type Size } from './layout'
import { barbell, chainDots, fieldDots, liftArt, monthDots, monthName, type Art, type Dot, type LiftArt } from './posters'

// The shared picture, drawn on a canvas: the same pixels are the preview, the thumbnail and the file.
// It is made like a screen of the app: rounded flat tiles, ink on pastel, dot figures, bare filled icons, near-black ground.
// Every figure reads the same way: its icon and name on one line, the number under them, all from one left edge.
// All type comes from TYPE. On a photo the figures stand open in white, with air around them; without one they are tiles.
// The colours do not follow the light or dark app; the orange tile turns lavender in yoga mode.

export type Which = 'before' | 'now'
export type Photo = { img: CanvasImageSource; width: number; height: number; view: View }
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
  /** What the one-idea posters are drawn from. */
  art?: Art
  /** The lift on the Lift poster. */
  lift?: Figure | null
}
/** Where a photo is on the picture. */
export type Frame = Box & { which: Which }

type Poster = 'visits' | 'lift' | 'streak' | 'month'
type Ink = { grounds: Record<Poster, string>; ground: string; black: string; white: string; ink: string; hero: string; empty: string; tones: string[]; body: string; dot: string }
/** `thumb` is a small preview: words too small to read there are left out. */
type Pen = { ctx: CanvasRenderingContext2D; c: Ink; thumb: boolean }

function colours(): Ink {
  const css = getComputedStyle(document.documentElement)
  const v = (n: string) => css.getPropertyValue(n).trim()
  const yoga = document.documentElement.dataset?.mode === 'yoga'
  // In yoga the large tile is lavender, so its near twin gives way to white.
  const lilac = yoga ? v('--status-fg') : v('--ref-lilac')
  return {
    // The posters' grounds, from the app's tiles; in yoga mode the orange one is lavender by itself.
    grounds: { streak: v('--ref-orange'), lift: v('--ref-yellow'), month: v('--ref-lilac'), visits: v('--ref-blue') },
    ground: '',
    black: v('--tabs-bg'), white: v('--status-fg'), ink: v('--occ-fg'), hero: v('--ref-orange'), empty: v('--status-neutral'),
    tones: [lilac, v('--ref-pink'), v('--ref-yellow'), v('--ref-blue'), v('--ref-brown')],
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

/** The words on up to `max` lines at `px`, or nothing when they do not fit whole. */
function wrap(p: Pen, name: string, maxW: number, max: number, font: string) {
  const rows: string[] = []
  for (const word of name.split(/\s+/)) {
    const joined = rows.length ? `${rows[rows.length - 1]} ${word}` : word
    if (rows.length && widthOf(p, joined, font) <= maxW) rows[rows.length - 1] = joined
    else rows.push(word)
  }
  return rows.length <= max && rows.every((r) => widthOf(p, r, font) <= maxW) ? rows : null
}
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** A lift too long to show whole is "Best lift". */
const namesOf = (f: Figure) => (f.kind === 'lift' ? [f.label, 'Best lift'] : [f.label]).map(sentence)

/** Inside a tile: from its edge to the ink, and from the name to the number. */
const PAD = 48
const UNDER = 24
const RADIUS = 72
/** A tile one line high is a row of the app, less round than a tile. */
const ROW_RADIUS = 48
/** The bare icon beside a name, and the room between them. */
const MARK = 60
const BESIDE = 16
const inkOf = (name: keyof typeof ICON_PATHS) => ((ICON_INK[name][1] - ICON_INK[name][0]) / 256) * MARK

type Label = { px: number; rows: string[]; h: number }
/** Every name on a picture at one size: a long one takes two lines first, and if one must shrink they all do. */
function labelsOf(p: Pen, asks: { f: Figure; w: number; max?: number }[]): Label[] {
  const room = (f: Figure, w: number) => w - inkOf(f.kind) - BESIDE
  const px = Math.min(TYPE.label[0], ...asks.map(({ f, w, max = 2 }) =>
    TYPE.label.find((s) => wrap(p, namesOf(f)[0], room(f, w), max, body(p, s))) ?? TYPE.label[0]))
  return asks.map(({ f, w, max = 2 }) => {
    const names = namesOf(f)
    const rows = names.map((n) => wrap(p, n, room(f, w), max, body(p, px))).find(Boolean) ?? [names[names.length - 1]]
    // From the top of the capitals to the last baseline.
    return { px, rows, h: Math.round(px * (0.74 + (rows.length - 1) * 1.25)) }
  })
}
/** Icon and name: the icon's ink starts at `x` and is centred on the name, whose capitals start at `y`. */
function head(p: Pen, name: keyof typeof ICON_PATHS, l: Label, x: number, y: number, color: string, mark = color) {
  if (p.thumb) return
  glyph(p, name, x - (ICON_INK[name][0] / 256) * MARK, y + l.h / 2 - MARK / 2, MARK, mark)
  const words = x + inkOf(name) + BESIDE
  l.rows.forEach((r, i) => text(p.ctx, r, words, y + l.px * (0.74 + i * 1.25), { font: body(p, l.px), color }))
}

/** From a number's last dot to its unit. */
const UNIT_GAP = 16
function figureWidth(p: Pen, f: Figure, px: number) {
  return widthOf(p, f.value, dots(p, px)) + (f.unit ? UNIT_GAP + widthOf(p, f.unit, body(p, TYPE.unit)) : 0)
}
/** The largest step up to `cap` at which every figure fits `w` by `h`. A dot figure stands about 0.72 of its size above the baseline. */
function sizeFor(p: Pen, figures: Figure[], w: number, h: number, cap = TYPE.number[0], steps = TYPE.number) {
  const fits = (px: number) => px <= cap && px * 0.72 <= h && figures.every((f) => figureWidth(p, f, px) <= w)
  return steps.find(fits) ?? steps[steps.length - 1]
}
/** The number with its ink starting at `x`, its unit close beside it on the same baseline. */
function figure(p: Pen, f: Figure, x: number, base: number, px: number, color = p.c.ink) {
  p.ctx.font = dots(p, px)
  const m = p.ctx.measureText(f.value)
  const at = x + (m.actualBoundingBoxLeft ?? 0)
  text(p.ctx, f.value, at, base, { font: dots(p, px), color })
  if (f.unit) text(p.ctx, f.unit, at + (m.actualBoundingBoxRight ?? m.width) + UNIT_GAP, base, { font: body(p, TYPE.unit), color })
}

/**
 * The hero and its equals, as the app's tiles are laid out: the name at the top, the number at the foot.
 * The equals share one number size. A low tile is one line: the name on the left, the number on the right.
 */
function statTiles(p: Pen, boxes: Box[], figures: Figure[]) {
  const low = boxes.map((b) => b.h < 240)
  const inner = boxes.map((b) => b.w - 2 * PAD)
  // A short tile gives its room to the number, not to the padding.
  const padY = boxes.map((b) => (b.h < 320 ? 32 : PAD))
  // Row numbers are settled first, so each name gets the rest of its line.
  const oneLine = boxes.map((b, i) => (low[i] ? sizeFor(p, [figures[i]], inner[i] / 2, b.h - 48, TYPE.others) : 0))
  const labels = labelsOf(p, boxes.map((b, i) => ({
    f: figures[i],
    w: low[i] ? inner[i] - figureWidth(p, figures[i], oneLine[i]) - UNDER : inner[i],
    max: low[i] && b.h < 140 ? 1 : 2,
  })))
  const size = (i: number, cap?: number) => (low[i] ? oneLine[i] : sizeFor(p, [figures[i]], inner[i], boxes[i].h - 2 * padY[i] - labels[i].h - UNDER, cap))
  const lead = size(0)
  const shared = Math.min(...boxes.slice(1).map((_, i) => size(i + 1, TYPE.others)))
  boxes.forEach((b, i) => {
    const [f, l, px] = [figures[i], labels[i], i ? shared : lead]
    fill(p, b, low[i] ? ROW_RADIUS : RADIUS, i ? p.c.tones[(i - 1) % p.c.tones.length] : p.c.hero)
    if (low[i]) {
      const mid = b.y + b.h / 2
      head(p, f.kind, l, b.x + PAD, mid - l.h / 2, p.c.ink)
      figure(p, f, b.x + b.w - PAD - figureWidth(p, f, px), mid + px * 0.36, px)
    } else {
      head(p, f.kind, l, b.x + PAD, b.y + padY[i], p.c.ink)
      figure(p, f, b.x + PAD, b.y + b.h - padY[i], px)
    }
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

/** `s` with its end cut to an ellipsis until it fits. */
function clip(p: Pen, s: string, maxW: number, font: string) {
  if (widthOf(p, s, font) <= maxW) return s
  let cut = s
  while (cut && widthOf(p, `${cut}…`, font) > maxW) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}…`
}

/** The gym's name: large on one line, else smaller on up to two, else cut with an ellipsis. */
function nameRows(p: Pen, name: string, maxW: number) {
  const [big, small] = TYPE.gym
  const one = wrap(p, name, maxW, 1, body(p, big, 900))
  if (one) return { px: big, rows: one }
  const font = body(p, small, 900)
  const two = wrap(p, name, maxW, 2, font)
  if (two) return { px: small, rows: two }
  const words = name.split(/\s+/)
  let first = words.length - 1
  while (first > 1 && widthOf(p, words.slice(0, first).join(' '), font) > maxW) first--
  return { px: small, rows: [words.slice(0, first || 1).join(' '), words.slice(first || 1).join(' ')].filter(Boolean).map((r) => clip(p, r, maxW, font)) }
}
/** Gym icon and name with the member's first name under it, ending by `right`. */
function header(p: Pen, d: Journey, size: Size, right: number) {
  const { top } = SIZES[size]
  gymIcon(p, d.icon, MARGIN, top)
  if (p.thumb) return
  const x = MARGIN + (d.icon ? ICON + 24 : 0)
  const main = d.gym || d.name
  if (!main) return
  const sub = d.gym ? d.name : ''
  const { px, rows } = nameRows(p, main, right - x)
  const step = px * 1.15
  const under = TYPE.name * 1.25
  // Centred on the icon by what is seen: from the first capitals to the last baseline.
  const first = top + (ICON - px * 0.72 - (rows.length - 1) * step - (sub ? under : 0)) / 2 + px * 0.72
  rows.forEach((r, i) => text(p.ctx, r, x, first + i * step, { font: body(p, px, 900), color: p.c.white }))
  const font = body(p, TYPE.name, 500)
  if (sub) text(p.ctx, clip(p, sub, right - x, font), x, first + (rows.length - 1) * step + under, { font, color: p.c.white })
}

/** markr. at the foot: in the right corner, or under the words when a photo has the right side. */
function wordmark(p: Pen, size: Size, left = false) {
  const { w, bottom } = SIZES[size]
  if (p.thumb) return
  drawMarkr(p.ctx, left ? MARGIN : w - MARGIN, bottom, TYPE.gym[0], left ? 'left' : 'right', p.c.white)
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

/** Where a photo will go, on a small preview only: a plain area with a picture icon, `at` of the way down it. */
function emptyPhoto(p: Pen, b: Box, r: number, at = 0.5) {
  fill(p, b, r, p.c.empty)
  const px = Math.min(b.w, b.h) * 0.5
  glyph(p, 'picture', b.x + (b.w - px) / 2, b.y + b.h * at - px / 2, px, p.c.white)
}

/** A small white pill naming a photo, from `x`, or ending there. */
const PILL = 80
function pill(p: Pen, words: string, x: number, y: number, end = false) {
  if (p.thumb) return
  const font = body(p, TYPE.name)
  const w = widthOf(p, words, font) + 64
  const left = end ? x - w : x
  fill(p, { x: left, y, w, h: PILL }, PILL / 2, p.c.white)
  text(p.ctx, words, left + w / 2, y + 57, { font, color: p.c.ink, align: 'center' })
}

/** Open figures on or beside a photo: the first one large, the rest side by side under it. A low or very wide box has the rest beside the first: one of them, or two stacked. */
function openFigures(p: Pen, b: Box, figures: Figure[], anchor: 'foot' | 'middle') {
  const [first, ...others] = figures
  const n = others.length
  const low = b.h < 500
  const stacked = n > 0 && (b.w > 1200 || (low && n > 1))
  const line = n === 1 && !stacked && low
  const heroW = stacked ? Math.round(b.w * (low ? 0.46 : 0.55)) : line ? Math.round(b.w * 0.55) : b.w
  const colW = stacked ? b.w - heroW - GROUP : line ? (b.w - heroW - GROUP * n) / n : (b.w - GROUP * (n - 1)) / n
  const [l, ...heads] = labelsOf(p, figures.map((f, i) => ({ f, w: i ? colW : heroW })))
  // The others share one name height and one number size, so their lines match across.
  const words = Math.max(0, ...heads.map((h) => h.h))
  const room = stacked ? (b.h - GROUP * (n - 1)) / n - words - UNDER : b.h - words - UNDER
  const px = sizeFor(p, others, colW, room, TYPE.others)
  const each = n ? words + UNDER + Math.ceil(px * 0.72) : 0
  const restH = stacked ? each * n + GROUP * (n - 1) : each
  const under = n && !stacked && !line ? restH + GROUP : 0
  const big = sizeFor(p, [first], heroW, b.h - under - l.h - UNDER)
  const heroH = l.h + UNDER + Math.ceil(big * 0.72)
  const total = under ? heroH + under : Math.max(heroH, restH)
  const foot = anchor === 'foot' ? b.y + b.h : b.y + Math.round((b.h + total) / 2)
  // Side by side, the large number and the last of the others stand on one baseline.
  const heroFoot = foot - under
  head(p, first.kind, l, b.x, heroFoot - heroH, p.c.white, p.c.hero)
  figure(p, first, b.x, heroFoot, big, p.c.white)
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
  text(p.ctx, 'Day one', b.x + b.w / 2, b.y + b.h / 2 + TYPE.others * 0.36, { font: body(p, TYPE.others, 900), color, align: 'center' })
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
  if (d.figures.length) openFigures(p, words, d.figures, wide ? 'middle' : 'foot')
  header(p, d, size, wide ? frame.x - MARGIN : w - MARGIN - (named ? 232 : 0))
  wordmark(p, size, wide)
  if (named) pill(p, which === 'before' ? 'Before' : 'Now', wide ? frame.x + 32 : w - MARGIN, wide ? SIZES[size].bottom - PILL : top + (ICON - PILL) / 2, !wide)
  return [{ ...frame, which }]
}

function photoDesign(p: Pen, d: Journey, size: Size): Frame[] {
  const ph = d.photos.now
  if (ph) return onePhoto(p, d, size, 'now', ph)
  if (p.thumb) {
    const { frames: [frame], words } = photoBoxes(size, 1, d.figures.length)
    emptyPhoto(p, frame, 0, isWide(size) ? 0.5 : 0.36)
    if (d.figures.length) openFigures(p, words, d.figures, isWide(size) ? 'middle' : 'foot')
    header(p, d, size, SIZES[size].w - MARGIN)
    return []
  }
  // No photo: the same tiles as the Stats design.
  statsDesign(p, d, size)
  return []
}

function compareDesign(p: Pen, d: Journey, size: Size): Frame[] {
  const { before, now } = d.photos
  // A preview always shows both places, so it never looks like the Photo design.
  if ((!before || !now) && !p.thumb) {
    if (before) return onePhoto(p, d, size, 'before', before)
    return photoDesign(p, d, size)
  }
  const { frames, words } = photoBoxes(size, 2, d.figures.length)
  const wide = isWide(size)
  const out = (['before', 'now'] as const).map((which, i): Frame => {
    const b = frames[i]
    const ph = d.photos[which]
    if (ph) photoIn(p, ph, b, RADIUS)
    else emptyPhoto(p, b, RADIUS)
    pill(p, which === 'before' ? 'Before' : 'Now', b.x + 32, b.y + b.h - PILL - 32)
    return { ...b, which }
  })
  if (d.figures.length) openFigures(p, words, d.figures, wide ? 'middle' : 'foot')
  header(p, d, size, wide ? frames[0].x - MARGIN : SIZES[size].w - MARGIN)
  wordmark(p, size, wide)
  return out
}

function disc(p: Pen, d: Dot, color: string) {
  p.ctx.fillStyle = color
  p.ctx.beginPath()
  p.ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2)
  p.ctx.fill()
}
/** Something in ink, but only just there. */
function faint(p: Pen, paint: () => void) {
  p.ctx.save()
  p.ctx.globalAlpha = 0.22
  paint()
  p.ctx.restore()
}
/** The newest: white inside a rim of ink, so it stands out on every ground. */
function newest(p: Pen, d: Dot) {
  disc(p, d, p.c.ink)
  disc(p, { ...d, r: d.r * 0.56 }, p.c.white)
}
/** Loose dots, the newest marked. */
const newestLast = (p: Pen, dots: Dot[]) => dots.forEach((d, i) => (i === dots.length - 1 ? newest(p, d) : disc(p, d, p.c.ink)))

/** The streak: a thick line through every day, turning back at each end, never lifted. */
function chain(p: Pen, n: number, b: Box) {
  const { dots, pitch } = chainDots(n, b)
  p.ctx.strokeStyle = p.c.ink
  p.ctx.lineWidth = pitch * 0.3
  p.ctx.beginPath()
  p.ctx.moveTo(dots[0].x, dots[0].y)
  for (let i = 1; i < dots.length; i++) {
    const [a, z] = [dots[i - 1], dots[i]]
    if (a.y === z.y) p.ctx.lineTo(z.x, z.y)
    else {
      // Round the turn, out to the side the row was heading.
      const right = i < 2 || a.x >= dots[i - 2].x
      p.ctx.arc(a.x, (a.y + z.y) / 2, pitch / 2, -Math.PI / 2, Math.PI / 2, !right)
    }
  }
  p.ctx.stroke()
  dots.forEach((d, i) => (i === dots.length - 1 ? newest(p, d) : disc(p, d, p.c.ink)))
}

/** Plates only where the bar's weight is really known; a dumbbell claims none. */
function liftDrawing(p: Pen, art: LiftArt, b: Box) {
  const pillIn = (x: number, y: number, w: number, h: number) => fill(p, { x, y, w, h }, Math.min(w, h) / 2, p.c.ink)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const u = Math.min(b.w / 900, b.h / 600, 1.2)
  if (art.kind === 'barbell') {
    const { bar, discs } = barbell(art.side, b)
    for (const x of [...bar, ...discs]) pillIn(x.x, x.y, x.w, x.h)
  } else if (art.kind === 'dumbbell') {
    pillIn(cx - 330 * u, cy - 28 * u, 660 * u, 56 * u)
    for (const side of [-1, 1]) {
      pillIn(cx + side * 200 * u - 55 * u, cy - 220 * u, 110 * u, 440 * u)
      pillIn(cx + side * 320 * u - 45 * u, cy - 150 * u, 90 * u, 300 * u)
    }
  } else if (art.kind === 'reps') {
    for (const d of fieldDots(art.n, b)) disc(p, d, p.c.ink)
  } else {
    // A round clock face for each minute begun: filled as far as the time went.
    fieldDots(Math.max(1, Math.ceil(art.seconds / 60)), b, 480).forEach((d, i) => {
      const r = d.r * 1.5
      const part = Math.min(1, art.seconds / 60 - i)
      faint(p, () => disc(p, { ...d, r }, p.c.ink))
      p.ctx.fillStyle = p.c.ink
      p.ctx.beginPath()
      p.ctx.moveTo(d.x, d.y)
      p.ctx.arc(d.x, d.y, r, -Math.PI / 2, -Math.PI / 2 + part * Math.PI * 2)
      p.ctx.fill()
    })
  }
}

/** What a poster draws, its one number and its one line; nothing when there is not enough to draw. */
function posterParts(d: Journey) {
  const art = d.art
  if (d.design === 'lift') {
    const f = d.lift
    const drawing = f && liftArt(f)
    return f && drawing ? { f, line: sentence(f.label), paint: (p: Pen, b: Box) => liftDrawing(p, drawing, b) } : null
  }
  if (!art) return null
  const count = (n: number, line: string, paint: (p: Pen, b: Box) => void) => ({ f: { id: d.design, kind: 'visits', value: String(n), unit: '', label: line } as Figure, line: sentence(line), paint })
  if (d.design === 'visits') return art.visits ? count(art.visits, art.visits === 1 ? 'visit' : 'visits', (p, b) => newestLast(p, fieldDots(art.visits, b))) : null
  if (d.design === 'streak') return d.streak && art.run.length ? count(art.run.length, d.streak.label, (p, b) => chain(p, art.run.length, b)) : null
  const m = art.month
  if (!m) return null
  const trained = m.days.filter((x) => x !== undefined).length
  return count(trained, `days in ${monthName(m.month)}`, (p, b) => {
    const dots = monthDots(m, b)
    const last = dots.map((x) => x.state !== 'rest').lastIndexOf(true)
    dots.forEach((x, i) => {
      if (x.state === 'rest') faint(p, () => disc(p, x, p.c.ink))
      else if (i === last) newest(p, x)
      else if (x.state === 'trained') disc(p, x, p.c.ink)
      // Visited, time unknown: an outline.
      else {
        disc(p, x, p.c.ink)
        disc(p, { ...x, r: x.r * 0.62 }, p.c.ground)
      }
    })
  })
}

/** One idea: the drawing, one number, one short line, then the gym, the first name and markr., all small. */
function posterDesign(p: Pen, d: Journey, size: Size) {
  const parts = posterParts(d)
  if (!parts) return statsDesign(p, d, size)
  const { art, who, name, line, words } = posterBoxes(size)
  // One flat ground of the app's own tile colours; everything on it is ink.
  p.c = { ...p.c, ground: p.c.grounds[d.design as Poster] }
  fill(p, { x: 0, y: 0, ...SIZES[size] }, 0, p.c.ground)
  parts.paint(p, art)
  const { f } = parts
  const px = sizeFor(p, [f], words, TYPE.poster[0], TYPE.poster[0], TYPE.poster)
  figure(p, f, MARGIN, line - TYPE.name - 24, px)
  if (p.thumb) return
  const font = body(p, TYPE.name)
  text(p.ctx, clip(p, parts.line, words, font), MARGIN, line, { font, color: p.c.ink })
  const wide = isWide(size)
  // Beside markr. on a tall picture.
  const room = words - (wide ? 0 : 240 + GROUP)
  const [gym, own] = [body(p, TYPE.gym[1], 900), body(p, TYPE.name, 500)]
  // The gym in bold with the first name under it, as on the Stats picture; either alone takes the foot.
  if (d.gym) text(p.ctx, clip(p, d.gym, room, gym), MARGIN, d.name || wide ? who : name, { font: gym, color: p.c.ink })
  if (d.name) text(p.ctx, clip(p, d.name, room, own), MARGIN, d.gym || !wide ? name : who, { font: own, color: p.c.ink })
  drawMarkr(p.ctx, wide ? MARGIN : SIZES[size].w - MARGIN, SIZES[size].bottom, TYPE.gym[0], wide ? 'left' : 'right', p.c.ink)
}

function statsDesign(p: Pen, d: Journey, size: Size) {
  const a = area(size)
  if (d.figures.length) statTiles(p, statBoxes(d.figures.length, a), d.figures)
  else {
    const [b] = statBoxes(0, a)
    fill(p, b, RADIUS, p.c.hero)
    dayOne(p, b, p.c.ink)
  }
  frameLine(p, d, size)
}

/**
 * Draws the picture, `scale` of its full size, and returns where the photos are in full-size pixels.
 * A `preview` without all its photos shows its design as a shape, with the places for them left empty.
 */
export function drawJourney(canvas: HTMLCanvasElement, d: Journey, size: Size, scale = 1, preview = false): Frame[] {
  const { w, h } = SIZES[size]
  const [cw, ch] = [Math.round(w * scale), Math.round(h * scale)]
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch }
  const ctx = canvas.getContext('2d')
  if (!ctx) return []
  const { before, now } = d.photos
  const complete = d.design === 'photo' ? !!now : d.design === 'compare' && !!before && !!now
  const p: Pen = { ctx, c: colours(), thumb: preview && !complete }
  ctx.save()
  ctx.scale(scale, scale)
  ctx.fillStyle = p.c.black
  ctx.fillRect(0, 0, w, h)
  let frames: Frame[] = []
  if (d.design === 'photo') frames = photoDesign(p, d, size)
  else if (d.design === 'compare') frames = compareDesign(p, d, size)
  else if (d.design === 'stats') statsDesign(p, d, size)
  else posterDesign(p, d, size)
  ctx.restore()
  return frames
}
