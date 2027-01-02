// The app's own name, as in the PWA manifest (vite.config.ts `manifest.name`). Change both together.
export const APP_NAME = 'Gym Management'

// The markr. wordmark is set in the dot font, weight 900, in --markr (see MarkrBrand.tsx and markrImage below).
const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

// The period is one solid circle, not the dot font's cluster of dots: diameter and gap as fractions of the font size (same as MarkrWord).
const DOT = 0.17
const GAP = 0.06

/** Draws "markr." on a canvas: the word in the dot font, the period as one circle. `height` is the font size in px. Returns its width. */
export function drawMarkr(ctx: CanvasRenderingContext2D, x: number, y: number, height: number, align: CanvasTextAlign = 'left', color = css('--markr')) {
  ctx.save()
  ctx.font = `900 ${height}px ${css('--font-dot')}`
  ctx.fillStyle = color
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const d = DOT * height
  const total = ctx.measureText('markr').width + GAP * height + d
  const x0 = align === 'right' ? x - total : align === 'center' ? x - total / 2 : x
  ctx.fillText('markr', x0, y)
  ctx.beginPath()
  ctx.arc(x0 + total - d / 2, y - d / 2, d / 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  return total
}

/** The wordmark as a PNG data URL (for the PDF footer), with its width/height ratio. */
export async function markrImage(height = 96) {
  await document.fonts.load(`900 ${height}px ${css('--font-dot')}`).catch(() => [])
  const c = document.createElement('canvas')
  const ctx = c.getContext('2d')!
  ctx.font = `900 ${height}px ${css('--font-dot')}`
  const m = ctx.measureText('markr')
  c.width = Math.ceil(m.width + (GAP + DOT) * height) + 4
  c.height = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 4
  drawMarkr(c.getContext('2d')!, 2, 2 + Math.ceil(m.actualBoundingBoxAscent), height)
  return { url: c.toDataURL('image/png'), ratio: c.width / c.height }
}
