// The app's own name, as in the PWA manifest (vite.config.ts `manifest.name`). Change both together.
export const APP_NAME = 'Gym Management'

// The markr. wordmark is set in the dot font, weight 900, in --markr (see MarkrBrand.tsx and markrImage below).
const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

/** Draws "markr." in the dot font on a canvas: `height` is the font size in px. */
export function drawMarkr(ctx: CanvasRenderingContext2D, x: number, y: number, height: number, align: CanvasTextAlign = 'left') {
  ctx.save()
  ctx.font = `900 ${height}px ${css('--font-dot')}`
  ctx.fillStyle = css('--markr')
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('markr.', x, y)
  ctx.restore()
}

/** The wordmark as a PNG data URL (for the PDF footer), with its width/height ratio. */
export async function markrImage(height = 96) {
  await document.fonts.load(`900 ${height}px ${css('--font-dot')}`).catch(() => [])
  const c = document.createElement('canvas')
  const ctx = c.getContext('2d')!
  ctx.font = `900 ${height}px ${css('--font-dot')}`
  const m = ctx.measureText('markr.')
  c.width = Math.ceil(m.width) + 4
  c.height = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 4
  drawMarkr(c.getContext('2d')!, 2, 2 + Math.ceil(m.actualBoundingBoxAscent), height)
  return { url: c.toDataURL('image/png'), ratio: c.width / c.height }
}
