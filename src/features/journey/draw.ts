import { drawMarkr } from '@/lib/brand'
import { fit, text } from '@/features/member/card/drawCard'
import { cropRect, type View } from './crop'
import type { Figure, FigureKey } from './figures'

// The journey picture, drawn on a canvas: the same pixels are the preview and the file that is shared.
// Flat fills only. It looks the same in the light and dark app: every colour here is a theme-independent token,
// except --accent, which is what turns lavender in yoga mode.

export type Design = 'pair' | 'number' | 'under'
export type Size = 'story' | 'post'
export type Which = 'before' | 'now'
export type Photo = { img: CanvasImageSource; width: number; height: number; view: View }
export type Journey = {
  name: string
  gym: string
  logo: HTMLImageElement | null
  /** Only the figures the member left on. */
  figures: Figure[]
  /** The one the big-number design shows. */
  hero: FigureKey | null
  /** The hero is a record just set. */
  record: boolean
  photos: Partial<Record<Which, Photo>>
}
export type Frame = { which: Which; x: number; y: number; w: number; h: number; circle: boolean }

export const WIDTH = 1080
// A story keeps its top 250 and bottom 340 px clear of words: the apps lay their own buttons there.
export const SIZES: Record<Size, { h: number; top: number; bottom: number }> = {
  story: { h: 1920, top: 250, bottom: 1580 },
  post: { h: 1350, top: 56, bottom: 1350 },
}
const M = 64
const INNER = WIDTH - 2 * M
const BAND = 152

type Ink = { black: string; white: string; ink: string; accent: string; body: string; dot: string }
type Pen = { ctx: CanvasRenderingContext2D; c: Ink; h: number; top: number; bandTop: number; size: Size; frames: Frame[] }

function colours(): Ink {
  const css = getComputedStyle(document.documentElement)
  const v = (n: string) => css.getPropertyValue(n).trim()
  return { black: v('--tabs-bg'), white: v('--status-fg'), ink: v('--occ-fg'), accent: v('--accent'), body: v('--font-body'), dot: v('--font-dot') }
}

const heavy = (p: Pen, px: number) => `900 ${px}px ${p.c.body}`
const bold = (p: Pen, px: number) => `700 ${px}px ${p.c.body}`
const dots = (p: Pen, px: number) => `900 ${px}px ${p.c.dot}`
const tight = (px: number) => -Math.round(px * 0.025)

function block(p: Pen, x: number, y: number, w: number, h: number, fill: string, r = 0, alpha = 1) {
  p.ctx.save()
  p.ctx.globalAlpha = alpha
  p.ctx.fillStyle = fill
  p.ctx.beginPath()
  p.ctx.roundRect(x, y, w, h, r)
  p.ctx.fill()
  p.ctx.restore()
}
function disc(p: Pen, x: number, y: number, r: number, fill: string) {
  p.ctx.fillStyle = fill
  p.ctx.beginPath()
  p.ctx.arc(x, y, r, 0, Math.PI * 2)
  p.ctx.fill()
}

const widthOf = (p: Pen, s: string, font: string, spacing = 0) => {
  p.ctx.save()
  p.ctx.font = font
  p.ctx.letterSpacing = `${spacing}px`
  const w = p.ctx.measureText(s).width
  p.ctx.restore()
  return w
}

/** Cuts with an ellipsis where the text would pass the width. */
function clip(p: Pen, s: string, font: string, maxW: number) {
  if (widthOf(p, s, font) <= maxW) return s
  const chars = Array.from(s)
  while (chars.length > 1 && widthOf(p, `${chars.join('').trimEnd()}…`, font) > maxW) chars.pop()
  return `${chars.join('').trimEnd()}…`
}

/** At most `max` lines; the last one is cut if the words still do not fit. */
function wrap(p: Pen, s: string, font: string, maxW: number, max: number) {
  const out: string[] = []
  let line = ''
  const words = s.trim().split(/\s+/)
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]
    if (!line || widthOf(p, next, font) <= maxW) { line = next; continue }
    if (out.length === max - 1) { line = [line, ...words.slice(i)].join(' '); break }
    out.push(line)
    line = words[i]
  }
  return [...out, line].map((l) => clip(p, l, font, maxW))
}

const isCut = (rows: string[]) => rows.some((r) => r.endsWith('…'))

/** A person's or gym's name on up to two lines, made smaller until none of it is cut. Only a name that cannot fit
 *  at `min` is cut. */
function nameFit(p: Pen, s: string, size: number, min: number, font: (px: number) => string, maxW = INNER) {
  let px = size
  let rows = wrap(p, s, font(px), maxW, 2)
  while (px > min && isCut(rows)) {
    px = Math.max(min, px - 4)
    rows = wrap(p, s, font(px), maxW, 2)
  }
  return { px, rows }
}

/** What a figure may be called, fullest first: an exercise name too long for its place loses its reps, then gives
 *  way to "best lift". */
const namesOf = (f: Figure) => (f.key === 'lift' ? [f.label, f.label.split(',')[0], 'best lift'] : [f.label])

/** The first of `names` that fits whole in `maxRows` lines between `size` and `min`. A label is never cut: null when
 *  none fits, and the caller has to make room. */
function labelFit(p: Pen, names: string[], maxW: number, maxRows: number, size: number, min: number, font: (px: number) => string) {
  for (const name of names) {
    for (let px = size; px >= min; px -= 2) {
      const rows = wrap(p, name, font(px), maxW, maxRows)
      if (!isCut(rows)) return { px, rows }
    }
  }
  return null
}
const labelOr = (p: Pen, names: string[], maxW: number, maxRows: number, size: number, min: number, font: (px: number) => string) =>
  labelFit(p, names, maxW, maxRows, size, min, font) ?? { px: min, rows: [] as string[] }

/** One line shrunk to the width, cut only at the smallest size. Returns the size used. */
function line(p: Pen, s: string, x: number, y: number, maxW: number, size: number, min: number, color: string, align: CanvasTextAlign = 'left', font = heavy) {
  const px = fit(p.ctx, s, maxW, size, (n) => font(p, n), min)
  text(p.ctx, clip(p, s, font(p, px), maxW), x, y, { font: font(p, px), color, align, spacing: px > 72 ? tight(px) : 0 })
  return px
}

// The unit is about a quarter of the number, never under 40px.
const unitPx = (px: number) => Math.max(40, Math.round(px * 0.28))
const numberWidth = (p: Pen, f: Figure, px: number) =>
  widthOf(p, f.value, dots(p, px)) + (f.unit ? Math.round(px * 0.06) + widthOf(p, f.unit, heavy(p, unitPx(px))) : 0)
/** The largest size up to `size` that fits. Dot numbers are never under 84px: 28px on a phone. */
function numberSize(p: Pen, f: Figure, maxW: number, size: number) {
  let px = size
  while (px > 84 && numberWidth(p, f, px) > maxW) px -= 4
  return Math.max(84, px)
}

/** A figure's number in dots with its unit beside it, shrunk to the width. `x` is the left, centre or right edge. */
function number(p: Pen, f: Figure, x: number, y: number, maxW: number, size: number, color: string, align: 'left' | 'center' | 'right' = 'left') {
  const px = numberSize(p, f, maxW, size)
  const w = numberWidth(p, f, px)
  const left = align === 'left' ? x : align === 'right' ? x - w : x - w / 2
  text(p.ctx, f.value, left, y, { font: dots(p, px), color })
  if (f.unit) text(p.ctx, f.unit, left + w, y, { font: heavy(p, unitPx(px)), color, align: 'right' })
  return px
}

/** The gym's logo in a disc that contrasts with it, then its name. */
function gymMark(p: Pen, d: Journey, x: number, y: number, maxW: number, color: string) {
  let tx = x
  const s = 96
  if (d.logo) {
    const probe = document.createElement('canvas')
    probe.width = probe.height = 24
    const q = probe.getContext('2d', { willReadFrequently: true })!
    q.drawImage(d.logo, 0, 0, 24, 24)
    const px = q.getImageData(0, 0, 24, 24).data
    let sum = 0
    let n = 0
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 128) { sum += px[i] * 0.3 + px[i + 1] * 0.6 + px[i + 2] * 0.1; n++ }
    const solid = n > 24 * 24 * 0.9
    p.ctx.save()
    p.ctx.beginPath()
    p.ctx.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2)
    p.ctx.clip()
    p.ctx.fillStyle = n && sum / n > 150 ? p.c.black : p.c.white
    p.ctx.fillRect(x, y, s, s)
    const k = (solid ? Math.max : Math.min)(s / d.logo.width, s / d.logo.height) * (solid ? 1 : 0.84)
    p.ctx.drawImage(d.logo, x + (s - d.logo.width * k) / 2, y + (s - d.logo.height * k) / 2, d.logo.width * k, d.logo.height * k)
    p.ctx.restore()
    tx += s + 24
  }
  const room = maxW - (tx - x)
  // The name is how a viewer knows the gym: with no logo beside it, it is set larger.
  const { px: one, rows } = nameFit(p, d.gym, d.logo ? 60 : 72, 40, (n) => heavy(p, n), room)
  const step = Math.round(one * 1.1)
  rows.forEach((r, i) => text(p.ctx, r, tx, y + 48 + one * 0.36 + (i - (rows.length - 1) / 2) * step, { font: heavy(p, one), color }))
  return tx - x + Math.max(0, ...rows.map((r) => widthOf(p, r, heavy(p, one))))
}

/** The gym on a black pill across the seam under the photos: always easy to read, and never over a face. */
const SEAM = 72
function gymSeam(p: Pen, d: Journey, cy: number) {
  if (!d.gym && !d.logo) return
  const pad = d.logo ? 24 : 48
  const max = INNER - 96
  // Drawn once out of sight to measure it, so the pill is exactly as wide as the mark.
  const w = gymMark(p, d, M, -400, max, p.c.white)
  const x = (WIDTH - w) / 2
  block(p, x - pad, cy - SEAM, w + 2 * pad + (d.logo ? 24 : 0), 2 * SEAM, p.c.black, SEAM)
  gymMark(p, d, x, cy - 48, max, p.c.white)
}

function pill(p: Pen, s: string, x: number, y: number, fill: string, color: string, align: 'left' | 'center' | 'right' = 'left') {
  const w = widthOf(p, s, heavy(p, 44)) + 64
  const left = align === 'left' ? x : align === 'right' ? x - w : x - w / 2
  block(p, left, y, w, 84, fill, 42)
  text(p.ctx, s, left + w / 2, y + 57, { font: heavy(p, 44), color, align: 'center' })
}

function photo(p: Pen, ph: Photo, f: Frame) {
  p.ctx.save()
  p.ctx.beginPath()
  if (f.circle) p.ctx.arc(f.x + f.w / 2, f.y + f.h / 2, f.w / 2, 0, Math.PI * 2)
  else p.ctx.rect(f.x, f.y, f.w, f.h)
  p.ctx.clip()
  const c = cropRect(ph.width, ph.height, f.w, f.h, ph.view)
  p.ctx.imageSmoothingQuality = 'high'
  p.ctx.drawImage(ph.img, c.sx, c.sy, c.sw, c.sh, f.x, f.y, f.w, f.h)
  p.ctx.restore()
  p.frames.push(f)
}

/** "My gym runs on markr." on a band that bleeds off the bottom. */
function footer(p: Pen, fill: string, color: string) {
  block(p, 0, p.bandTop, WIDTH, p.h - p.bandTop, fill)
  // A story runs far past its safe area: the arcs keep that stretch from reading as empty.
  if (p.size === 'story') {
    p.ctx.save()
    p.ctx.beginPath()
    p.ctx.rect(0, p.bandTop, WIDTH, p.h - p.bandTop)
    p.ctx.clip()
    arcs(p, WIDTH - 80, p.h + 40, 560, color, 0.09)
    p.ctx.restore()
  }
  const y = p.bandTop + 104
  text(p.ctx, 'My gym runs on', M, y, { font: heavy(p, 56), color, spacing: -1 })
  drawMarkr(p.ctx, WIDTH - M, y, 112, 'right', color)
}

/** Weeks as the headline with the name under it; with no weeks yet, the name is the headline. Drawn upwards from `y`
 *  (the last baseline) and returns the top it reached. */
function headline(p: Pen, d: Journey, y: number, color: string, mark: string) {
  const since = d.figures.find((f) => f.key === 'since')
  if (!since) {
    const { px, rows } = nameFit(p, d.name, 128, 40, (n) => heavy(p, n))
    rows.forEach((r, i) => text(p.ctx, r, M, y - (rows.length - 1 - i) * px * 1.08, { font: heavy(p, px), color, spacing: tight(px) }))
    return y - (rows.length - 1) * px * 1.08 - px * 0.8
  }
  const { px, rows } = nameFit(p, d.name, 60, 40, (n) => bold(p, n))
  rows.forEach((r, i) => text(p.ctx, r, M, y - (rows.length - 1 - i) * 56, { font: bold(p, px), color }))
  const base = y - (rows.length - 1) * 56 - 88
  const big = p.size === 'story' ? 216 : 144
  text(p.ctx, since.value, M, base, { font: dots(p, big), color: mark })
  const x = M + widthOf(p, since.value, dots(p, big)) + 24
  line(p, `${since.unit} in`, x, base, WIDTH - M - x, big * 0.6, 80, color)
  return base - big * 0.76
}

/** Short tiles: the number with its name beside it, or, where any name would not fit there, every number with its
 *  name under it. */
function compact(p: Pen, boxes: { f: Figure; x: number; y: number; w: number }[], h: number) {
  const beside = boxes.map(({ f, x, w }) => {
    const left = x + 28 + numberWidth(p, f, numberSize(p, f, w * 0.62, 96)) + 24
    const fitted = labelFit(p, [f.label], x + w - 24 - left, Math.min(3, Math.floor((h - 24) / 40)), 36, 30, (n) => bold(p, n))
    return fitted && { ...fitted, left }
  })
  const side = beside.every(Boolean)
  // Stacked: the names along the bottom, one number size for all, as large as the tile's height and width allow.
  const under = boxes.map(({ f, w }) => labelOr(p, namesOf(f), w - 48, h >= 176 ? 2 : 1, 36, 28, (n) => bold(p, n)))
  const nameH = Math.max(...under.map((u) => u.rows.length * u.px * 1.12))
  const stacked = Math.min(...boxes.map(({ f, w }) => numberSize(p, f, w - 48, Math.min(160, Math.round((h - 52 - nameH) / 0.74)))))
  boxes.forEach(({ f, x, y, w }, i) => {
    block(p, x, y, w, h, i ? p.c.white : p.c.accent, 48, i ? 0.12 : 1)
    const color = i ? p.c.white : p.c.ink
    if (side) {
      const { px, rows, left } = beside[i]!
      number(p, f, x + 28, y + h / 2 + 32, w * 0.62, 96, color)
      rows.forEach((r, j) => text(p.ctx, r, left, y + h / 2 + px / 3 + (j - (rows.length - 1) / 2) * px * 1.12, { font: bold(p, px), color }))
      return
    }
    const { px, rows } = under[i]
    number(p, f, x + 24, y + h - 32 - nameH, w - 48, stacked, color)
    rows.forEach((r, j) => text(p.ctx, r, x + 24, y + h - 20 - (rows.length - 1 - j) * px * 1.12, { font: bold(p, px), color }))
  })
}

/** Tiles of one size in a grid, the first on the accent, all with one figure size. An odd one out takes a whole row. */
function tiles(p: Pen, list: Figure[], y0: number, height: number, cols: number) {
  const nrows = Math.ceil(list.length / cols)
  const th = (height - 16 * (nrows - 1)) / nrows
  const grid = list.map((f, i) => {
    const alone = cols === 2 && i === list.length - 1 && list.length % 2 === 1
    const w = alone || cols === 1 ? INNER : (INNER - 16 * (cols - 1)) / cols
    return { f, x: M + (alone ? 0 : (i % cols) * (w + 16)), y: y0 + Math.floor(i / cols) * (th + 16), w }
  })
  if (th < 240) return compact(p, grid, th)
  // A lone figure on a tall tile sits large in the middle of it.
  if (list.length === 1 && th > 400) {
    const f = list[0]
    const px = Math.min(560, numberSize(p, f, INNER - 80, th * 0.6))
    block(p, M, y0, INNER, th, p.c.accent, 48)
    const base = y0 + th / 2 + px * 0.24
    number(p, f, (WIDTH - numberWidth(p, f, px)) / 2, base, INNER - 80, px, p.c.ink)
    const label = labelOr(p, namesOf(f), INNER - 80, 2, 64, 40, (n) => bold(p, n))
    label.rows.forEach((r, i) => text(p.ctx, r, WIDTH / 2, base + 96 + i * label.px * 1.12, { font: bold(p, label.px), color: p.c.ink, align: 'center' }))
    return
  }
  const boxes = grid.map((b) => {
    const pad = b.w < 340 ? 28 : 40
    return { ...b, pad, label: labelOr(p, namesOf(b.f), b.w - 2 * pad, 3, b.w < 340 ? 40 : 48, 28, (n) => bold(p, n)) }
  })
  const size = Math.min(320, ...boxes.map((b) => numberSize(p, b.f, b.w - 2 * b.pad, Math.round((th - 72 - b.label.rows.length * b.label.px * 1.15) / 0.74))))
  boxes.forEach((b, i) => {
    block(p, b.x, b.y, b.w, th, i ? p.c.white : p.c.accent, 48, i ? 0.12 : 1)
    const color = i ? p.c.white : p.c.ink
    const step = b.label.px * 1.15
    b.label.rows.forEach((r, j) => text(p.ctx, r, b.x + b.pad, b.y + th - 32 - (b.label.rows.length - 1 - j) * step, { font: bold(p, b.label.px), color }))
    number(p, b.f, b.x + b.pad, b.y + th - 40 - b.label.rows.length * step, b.w - 2 * b.pad, size, color)
  })
}

/** The member card's arcs from the bottom right: flat, a shade apart. */
function arcs(p: Pen, cx: number, cy: number, radius: number, color: string, alpha: number) {
  p.ctx.save()
  p.ctx.globalAlpha = alpha
  for (const k of [1, 0.7, 0.4]) disc(p, cx, cy, radius * k, color)
  p.ctx.restore()
}

/** For a member with no figure yet: the arcs fill the space, so the picture is still whole. */
function filler(p: Pen, y0: number, y1: number, fill: string, color: string, alpha: number) {
  p.ctx.save()
  p.ctx.beginPath()
  p.ctx.roundRect(M, y0, INNER, y1 - y0, 48)
  p.ctx.clip()
  block(p, M, y0, INNER, y1 - y0, fill)
  arcs(p, WIDTH - M, y1, Math.max(INNER, y1 - y0), color, alpha)
  p.ctx.restore()
}

const both = (d: Journey) => ([d.photos.before && 'before', d.photos.now && 'now'].filter(Boolean) as Which[])
const WORD: Record<Which, string> = { before: 'Before', now: 'Now' }

/** Before and now side by side, the weeks and the figures under them. With no photo, the figures become the picture. */
function pair(p: Pen, d: Journey) {
  const have = both(d)
  const rest = d.figures.filter((f) => f.key !== 'since')
  const story = p.size === 'story'
  if (have.length) {
    // Two rows of two when there are four, or when a number is too wide for a third of the picture.
    const third = (INNER - 32) / 3 - 56
    const cols = rest.length > 3 || (rest.length === 3 && rest.some((f) => numberWidth(p, f, 84) > third)) ? 2 : Math.max(1, rest.length)
    const tileH = !rest.length ? 0 : rest.length <= cols ? (story ? 248 : 216) : story ? 440 : 376
    const tilesTop = p.bandTop - 32 - tileH
    const nameY = tilesTop - (rest.length ? 40 : 16)
    // The headline is measured on a spare pass, so the photos can take all the height it leaves.
    const photoH = headline(p, d, nameY, p.c.white, p.c.accent) - 32 - SEAM
    block(p, 0, 0, WIDTH, p.bandTop, p.c.black)
    const w = have.length === 2 ? (WIDTH - 8) / 2 : WIDTH
    have.forEach((which, i) => photo(p, d.photos[which]!, { which, x: i * (w + 8), y: 0, w, h: photoH, circle: false }))
    if (have.length === 2) have.forEach((which, i) => pill(p, WORD[which], i * (w + 8) + (i ? 24 : M), photoH - SEAM - 100, p.c.black, p.c.white))
    gymSeam(p, d, photoH)
    headline(p, d, nameY, p.c.white, p.c.accent)
    if (rest.length) tiles(p, rest, tilesTop, tileH, cols)
  } else {
    gymMark(p, d, M, p.top, INNER, p.c.white)
    const { px, rows } = nameFit(p, d.name, 136, 40, (n) => heavy(p, n))
    const first = p.top + 96 + 48 + px * 0.8
    rows.forEach((r, i) => text(p.ctx, r, M, first + i * px * 1.08, { font: heavy(p, px), color: p.c.white, spacing: tight(px) }))
    const y0 = first + (rows.length - 1) * px * 1.08 + 56
    const y1 = p.bandTop - 32
    const list = d.figures.slice(0, 4)
    if (list.length) tiles(p, list, y0, y1 - y0, list.length === 1 ? 1 : 2)
    else filler(p, y0, y1, p.c.accent, p.c.black, 0.12)
  }
  footer(p, p.c.accent, p.c.ink)
}

/** One giant number on the accent. Photos sit above it in matching circles; without them it sits in a black disc. */
function big(p: Pen, d: Journey) {
  block(p, 0, 0, WIDTH, p.h, p.c.accent)
  const have = both(d)
  const f = d.figures.find((x) => x.key === d.hero) ?? d.figures[0]
  const story = p.size === 'story'
  gymMark(p, d, M, p.top, INNER, p.c.ink)
  const head = p.top + 96
  const nameY = p.bandTop - 40
  const writeName = (size: number) => {
    const { px, rows } = nameFit(p, d.name, size, 40, (n) => bold(p, n))
    rows.forEach((r, i) => text(p.ctx, r, WIDTH / 2, nameY - (rows.length - 1 - i) * px * 1.15, { font: bold(p, px), color: p.c.ink, align: 'center' }))
    return nameY - (rows.length - 1) * px * 1.15
  }
  if (have.length) {
    // Small enough that the number stays the largest thing on the picture.
    const size = have.length === 2 ? (story ? 400 : 300) : story ? 480 : 340
    const gap = 40
    const x0 = (WIDTH - (have.length * size + (have.length - 1) * gap)) / 2
    const y = head + 32
    have.forEach((which, i) => {
      const x = x0 + i * (size + gap)
      disc(p, x + size / 2, y + size / 2, size / 2 + 12, p.c.black)
      photo(p, d.photos[which]!, { which, x, y, w: size, h: size, circle: true })
      if (have.length === 2) pill(p, WORD[which], x + size / 2, y + size - 60, p.c.black, p.c.white, 'center')
    })
    const labelY = writeName(52) - 80
    if (f) {
      const label = labelOr(p, namesOf(f), INNER, 2, 80, 44, (n) => heavy(p, n))
      const step = label.px * 1.1
      label.rows.forEach((r, i) => text(p.ctx, r, WIDTH / 2, labelY - (label.rows.length - 1 - i) * step, { font: heavy(p, label.px), color: p.c.ink, align: 'center' }))
      const numberY = labelY - (label.rows.length - 1) * step - 88
      const y0 = y + size + 40 + (d.record ? 100 : 0)
      const room = numberY - y0
      number(p, f, WIDTH / 2, numberY, INNER, Math.round(room / 0.72), p.c.ink, 'center')
      if (d.record) pill(p, 'New record', WIDTH / 2, y0 - 72, p.c.black, p.c.white, 'center')
    }
  } else {
    const y0 = head + 40
    const y1 = writeName(64) - 88
    const r = Math.min(INNER, y1 - y0) / 2
    const cy = (y0 + y1) / 2
    disc(p, WIDTH / 2, cy, r, p.c.black)
    if (f) {
      // Kept inside the disc: a chord a little in from its widest.
      const bare = { ...f, unit: '' }
      const px = numberSize(p, bare, r * 1.66, Math.round(r * 1.05))
      const base = cy + px * 0.3 - 40
      number(p, bare, WIDTH / 2, base, r * 1.66, px, p.c.accent, 'center')
      const label = labelOr(p, namesOf(f).map((n) => (f.unit ? `${f.unit} · ${n}` : n)), r * 1.5, 2, 72, 40, (n) => heavy(p, n))
      label.rows.forEach((row, i) => text(p.ctx, row, WIDTH / 2, base + 104 + i * label.px * 1.15, { font: heavy(p, label.px), color: p.c.white, align: 'center' }))
      if (d.record) pill(p, 'New record', WIDTH / 2, cy - r + 72, p.c.accent, p.c.ink, 'center')
    } else arcs(p, WIDTH / 2, cy, r * 0.8, p.c.accent, 0.3)
  }
  footer(p, p.c.black, p.c.accent)
}

/** A figure as a full-width row: name on the left, number on the right. */
function row(p: Pen, f: Figure, y: number, h: number, on: boolean, filled: boolean) {
  if (filled) block(p, M, y, INNER, h, on ? p.c.accent : p.c.white, 48, on ? 1 : 0.12)
  else block(p, M, y, INNER, 3, p.c.white, 0, 0.24)
  const color = filled && on ? p.c.ink : p.c.white
  const pad = filled ? 40 : 0
  const px = Math.min(Math.round(h * (filled ? 0.82 : 0.96)), 240)
  const used = number(p, f, WIDTH - M - pad, y + h / 2 + px * 0.34, INNER * 0.5, px, filled ? color : p.c.accent, 'right')
  const taken = widthOf(p, f.value, dots(p, used)) + (f.unit ? widthOf(p, f.unit, heavy(p, Math.max(40, used * 0.28))) : 0)
  const room = INNER - 2 * pad - taken - 32
  const { px: size, rows } = labelOr(p, namesOf(f), room, 2, h < 100 ? 40 : 48, 28, (n) => bold(p, n))
  rows.forEach((r, i) => text(p.ctx, r, M + pad, y + h / 2 + size * 0.36 + (i - (rows.length - 1) / 2) * size * 1.1, { font: bold(p, size), color }))
}

/** One photo large with the figures listed under it; with two, the before one sits in a circle on it. */
function under(p: Pen, d: Journey) {
  const have = both(d)
  const rest = d.figures.filter((f) => f.key !== 'since')
  const story = p.size === 'story'
  if (have.length) {
    const rowH = story ? 112 : rest.length > 3 ? 88 : 96
    const rowsTop = p.bandTop - 16 - rowH * rest.length
    const nameY = rowsTop - (rest.length ? 40 : 24)
    const photoH = headline(p, d, nameY, p.c.white, p.c.accent) - 32 - SEAM
    block(p, 0, 0, WIDTH, p.bandTop, p.c.black)
    const main = have.includes('now') ? 'now' : 'before'
    photo(p, d.photos[main]!, { which: main, x: 0, y: 0, w: WIDTH, h: photoH, circle: false })
    if (have.length === 2) {
      // Below the story's top strip, and smaller where the photo is short.
      const s = Math.min(story ? 360 : 288, photoH - SEAM - 60 - (story ? p.top : 24))
      const x = M
      const y = photoH - SEAM - 60 - s
      disc(p, x + s / 2, y + s / 2, s / 2 + 12, p.c.accent)
      photo(p, d.photos.before!, { which: 'before', x, y, w: s, h: s, circle: true })
      pill(p, WORD.before, x + s / 2, y + s - 52, p.c.accent, p.c.ink, 'center')
      pill(p, WORD.now, WIDTH - M, photoH - SEAM - 100, p.c.black, p.c.white, 'right')
    }
    gymSeam(p, d, photoH)
    headline(p, d, nameY, p.c.white, p.c.accent)
    rest.forEach((f, i) => row(p, f, rowsTop + i * rowH, rowH, i === 0, false))
  } else {
    gymMark(p, d, M, p.top, INNER, p.c.white)
    const since = d.figures.some((f) => f.key === 'since')
    // Spare pass for the height, then the headline sits right under the gym.
    const tall = 1000 - headline(p, d, 1000, p.c.white, p.c.accent)
    block(p, 0, p.top + 112, WIDTH, p.h, p.c.black)
    const base = p.top + 96 + 56 + tall
    headline(p, d, base, p.c.white, p.c.accent)
    const y0 = base + 56
    const space = p.bandTop - 32 - y0
    const list = rest.length ? rest : since ? [] : d.figures
    const h = (space - 16 * (list.length - 1)) / list.length
    if (!list.length) filler(p, y0, y0 + space, p.c.accent, p.c.black, 0.12)
    // One or two figures would be stretched thin as rows.
    else if (h > 300) tiles(p, list, y0, space, 1)
    else list.forEach((f, i) => row(p, f, y0 + i * (h + 16), h, i === 0, true))
  }
  footer(p, p.c.accent, p.c.ink)
}

const DRAW: Record<Design, (p: Pen, d: Journey) => void> = { pair, number: big, under }

/** Draws the picture and returns where the photos landed, so a drag on the preview moves the right one. */
export function drawJourney(canvas: HTMLCanvasElement, d: Journey, design: Design, size: Size): Frame[] {
  const { h, top, bottom } = SIZES[size]
  if (canvas.width !== WIDTH || canvas.height !== h) { canvas.width = WIDTH; canvas.height = h }
  const ctx = canvas.getContext('2d')
  if (!ctx) return []
  const p: Pen = { ctx, c: colours(), h, top, bandTop: bottom - BAND, size, frames: [] }
  block(p, 0, 0, WIDTH, h, p.c.black)
  DRAW[design](p, d)
  return p.frames
}
