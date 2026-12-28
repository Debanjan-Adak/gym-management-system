// Where everything goes on the picture, in its own 1080px-wide pixels. No drawing here, so it can be tested.

export type Size = 'story' | 'post'
export type Design = 'stats' | 'photo' | 'compare' | 'streak'
export type Box = { x: number; y: number; w: number; h: number }

export const WIDTH = 1080
export const MARGIN = 64
export const GAP = 24
export const ICON = 144
const WORDMARK = 72
// A story keeps its top 250 and bottom 340 px clear: the apps lay their own buttons there.
export const SIZES: Record<Size, { h: number; top: number; bottom: number }> = {
  story: { h: 1920, top: 250, bottom: 1580 },
  post: { h: 1350, top: 64, bottom: 1286 },
}
/** How many stats each design takes. */
export const LIMITS: Record<Design, number> = { stats: 6, photo: 3, compare: 3, streak: 0 }

/** Between the header line and markr.: the room for tiles and photos. */
export function area(size: Size): Box {
  const { top, bottom } = SIZES[size]
  const y = top + ICON + 32
  return { x: MARGIN, y, w: WIDTH - 2 * MARGIN, h: bottom - WORDMARK - GAP - y }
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

/** The hero on top, the rest equal under it, filling the box exactly. */
export function statBoxes(n: number, b: Box): Box[] {
  if (n <= 1) return [b]
  // Under the hero: columns and rows. Five do not make equal columns, so they are five rows.
  const [cols, rows] = ({ 2: [1, 1], 3: [2, 1], 4: [3, 1], 5: [2, 2], 6: [1, 5] } as Record<number, [number, number]>)[n]
  const share = ({ 2: 0.62, 3: 0.56, 4: 0.6, 5: 0.42, 6: 0.34 } as Record<number, number>)[n]
  const hero = Math.round(b.h * share)
  const rest = split(b.y + hero + GAP, b.h - hero - GAP, rows)
  return [{ ...b, h: hero }, ...rest.flatMap(([y, h]) => row({ ...b, y, h }, cols))]
}

/** The parts of the photo designs: where the photos go and where the stat row goes. */
export function photoBoxes(design: 'photo' | 'compare', size: Size, stats: number) {
  const a = area(size)
  const tall = stats ? (size === 'story' ? 360 : 320) : 0
  const tiles = stats ? row({ ...a, y: a.y + a.h - tall, h: tall }, stats) : []
  const above = { ...a, h: a.h - (stats ? tall + GAP : 0) }
  return { tiles, frames: design === 'compare' ? row(above, 2) : [above] }
}
