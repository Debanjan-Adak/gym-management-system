// Where everything goes on the picture, in its own pixels. No drawing here, so it can be tested.

export type Size = '3:4' | '9:16' | '16:9'
export type Design = 'visits' | 'lift' | 'streak' | 'month' | 'stats' | 'photo' | 'compare'
export type Box = { x: number; y: number; w: number; h: number }

export const MARGIN = 64
/** Between tiles. */
export const GAP = 24
/** Between the header, the middle and markr.: always more than inside a group. */
export const GROUP = 48
export const ICON = 144
export const WORDMARK = 48
/**
 * Every size of type on a picture: the design system's phone sizes, three times over.
 * `gym`, `label` and `number` step down only when the words or digits would not fit.
 */
export const TYPE = {
  /** Satoshi 900, and markr. The smaller one is for a name on two lines. */
  gym: [60, 48],
  /** The member's first name (500), a stat's name and its unit (700). */
  name: 48,
  unit: 48,
  label: [48, 40],
  /** Dot figures: the large one starts at the first, the others at `others`. */
  number: [288, 240, 192, 168, 144, 120, 96],
  others: 168,
  /** A poster's one number. */
  poster: [384, 336, 288, 240, 192, 168],
}
// A 9:16 story keeps its top 250 and bottom 340 px clear: the apps lay their own buttons there.
export const SIZES: Record<Size, { w: number; h: number; top: number; bottom: number }> = {
  '3:4': { w: 1080, h: 1440, top: 64, bottom: 1376 },
  '9:16': { w: 1080, h: 1920, top: 250, bottom: 1580 },
  '16:9': { w: 1920, h: 1080, top: 64, bottom: 1016 },
}
/** On a wide picture with photos, the column left of them that holds all the words. */
export const PANEL = 760
/** How many stats each design takes. */
export const LIMITS: Record<Design, number> = { visits: 0, lift: 0, streak: 0, month: 0, stats: 6, photo: 3, compare: 3 }

export const isWide = (size: Size) => SIZES[size].w > SIZES[size].h

/** Between the header line and markr.: the room for tiles and figures. */
export function area(size: Size): Box {
  const { w, top, bottom } = SIZES[size]
  const y = top + ICON + GROUP
  return { x: MARGIN, y, w: w - 2 * MARGIN, h: bottom - WORDMARK - GROUP - y }
}

/** `n` equal parts of `len` with a gap between, whole pixels, ending exactly at the far edge. */
function split(from: number, len: number, n: number) {
  const each = (len - GAP * (n - 1)) / n
  return Array.from({ length: n }, (_, i) => {
    const a = Math.round(from + i * (each + GAP))
    return [a, Math.round(from + i * (each + GAP) + each) - a] as const
  })
}

/** Equal tiles side by side. */
export const row = (b: Box, n: number): Box[] => split(b.x, b.w, n).map(([x, w]) => ({ x, y: b.y, w, h: b.h }))

/** The hero first and the rest equal, filling the box exactly: the hero on top, or on the left of a wide box. */
export function statBoxes(n: number, b: Box): Box[] {
  const wide = b.w > b.h
  // A lone stat is one card about as tall as the app's large tile, in the middle of a tall picture.
  if (n <= 1) {
    const h = wide ? b.h : Math.round(b.w * 0.75)
    return [{ ...b, y: b.y + Math.round((b.h - h) / 2), h }]
  }
  // The others: columns and rows. Five do not make equal columns, so they are five rows.
  const [cols, rows] = ({
    2: [1, 1], 3: wide ? [1, 2] : [2, 1], 4: [1, 3], 5: [2, 2], 6: [1, 5],
  } as Record<number, [number, number]>)[n]
  const share = wide ? (n < 5 ? 0.55 : 0.5) : ({ 2: 0.6, 3: 0.56, 4: 0.52, 5: 0.4, 6: 0.38 } as Record<number, number>)[n]
  const hero = Math.round((wide ? b.w : b.h) * share)
  const rest = wide ? { ...b, x: b.x + hero + GAP, w: b.w - hero - GAP } : { ...b, y: b.y + hero + GAP, h: b.h - hero - GAP }
  return [
    wide ? { ...b, w: hero } : { ...b, h: hero },
    ...split(rest.y, rest.h, rows).flatMap(([y, h]) => row({ ...rest, y, h }, cols)),
  ]
}

/** From the gym's baseline to the first name's, as on the Stats picture. */
const NAME_STEP = TYPE.name * 1.25

/** A one-idea poster: the room for its drawing, and the baselines under or beside it. */
export function posterBoxes(size: Size) {
  const { w, top, bottom } = SIZES[size]
  if (isWide(size)) {
    // The words hold the left column; the drawing has the rest.
    return { art: { x: PANEL, y: top, w: w - PANEL - MARGIN, h: bottom - top }, who: top + TYPE.name, name: top + TYPE.name + NAME_STEP, line: bottom - 240, words: PANEL - 2 * MARGIN }
  }
  // From the foot up: the gym with the first name under it (markr. beside), a wider gap, the line, and the number over it.
  const line = bottom - TYPE.name - 2 * GROUP
  const y = top + GROUP
  return { art: { x: MARGIN, y, w: w - 2 * MARGIN, h: line - TYPE.poster[0] - 2 * GROUP - y }, who: bottom - NAME_STEP, name: bottom, line, words: w - 2 * MARGIN }
}

/** The photo designs: where the photos go (one or two) and where the open figures go. */
export function photoBoxes(size: Size, photos: 1 | 2, stats: number): { frames: Box[]; words: Box } {
  const { w, h, top, bottom } = SIZES[size]
  const a = area(size)
  if (isWide(size)) {
    const frames = photos === 1 ? [{ x: PANEL, y: 0, w: w - PANEL, h }] : row({ x: PANEL, y: top, w: w - PANEL - MARGIN, h: bottom - top }, 2)
    return { frames, words: { ...a, w: PANEL - 2 * MARGIN } }
  }
  if (photos === 1) return { frames: [{ x: 0, y: 0, w, h }], words: a }
  const tall = !stats ? 0 : stats < 3 ? 288 : 432
  return { frames: row({ ...a, h: a.h - (stats ? tall + GROUP : 0) }, 2), words: { ...a, y: a.y + a.h - tall, h: tall } }
}
