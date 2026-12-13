import { APP_NAME } from '@/lib/brand'
import { formatDate } from '@/lib/format'

// Draws the member card on a canvas. The same function draws the preview and the downloaded PNG.
// Colors and fonts are read from the design tokens at draw time, so a re-skin changes the card too.

export type CardDesign = 'modern' | 'classic' | 'bold'
export type CardData = { full_name: string | null; member_no: string | null; gym_name: string | null; plan_name: string | null; end_date: string | null }

export const CARD_W = 1012 // ID-card shape (85.6 x 54 mm)
export const CARD_H = 638
const R = 40

export type Tokens = Record<'bg' | 'surface' | 'surface2' | 'border' | 'text' | 'muted' | 'accent' | 'accentFg' | 'paper' | 'paperFg' | 'sand', string> &
  Record<'display' | 'dot' | 'body', string>

export function readTokens(): Tokens {
  const css = getComputedStyle(document.documentElement)
  const v = (name: string) => css.getPropertyValue(name).trim()
  return {
    bg: v('--bg'), surface: v('--surface'), surface2: v('--surface-2'), border: v('--border'), text: v('--text'), muted: v('--text-muted'),
    accent: v('--accent'), accentFg: v('--accent-fg'), paper: v('--tile-paper'), paperFg: v('--tile-paper-fg'), sand: v('--tile-sand'),
    display: v('--font-display'), dot: v('--font-dot'), body: v('--font-body'),
  }
}

/** Shrinks the font until the text fits the width. Returns the size used. */
export function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, font: (px: number) => string, min = 20) {
  let px = size
  ctx.font = font(px)
  while (px > min && ctx.measureText(text).width > maxW) {
    px -= 2
    ctx.font = font(px)
  }
  return px
}

export function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, opts: { font: string; color: string; align?: CanvasTextAlign; spacing?: number; alpha?: number }) {
  ctx.save()
  ctx.font = opts.font
  ctx.fillStyle = opts.color
  ctx.textAlign = opts.align ?? 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.letterSpacing = `${opts.spacing ?? 0}px`
  ctx.globalAlpha = opts.alpha ?? 1
  ctx.fillText(s, x, y)
  ctx.restore()
}

function lines(d: CardData) {
  return {
    name: d.full_name?.trim() || 'Member',
    no: d.member_no?.trim() || null,
    gym: d.gym_name?.trim() || '',
    plan: d.plan_name?.trim() || 'No plan yet',
    valid: d.end_date ? `Valid till ${formatDate(`${d.end_date}T00:00:00+05:30`)}` : '',
  }
}

/** Waits for the app's fonts so the first draw does not use a fallback face. */
export async function loadCardFonts() {
  const t = readTokens()
  await Promise.all([`800 40px ${t.display}`, `700 40px ${t.dot}`, `600 40px ${t.body}`].map((f) => document.fonts.load(f).catch(() => [])))
}

export function drawCard(canvas: HTMLCanvasElement, data: CardData, design: CardDesign) {
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const t = readTokens()
  const l = lines(data)
  ctx.clearRect(0, 0, CARD_W, CARD_H)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(0, 0, CARD_W, CARD_H, R)
  ctx.clip()
  if (design === 'modern') modern(ctx, t, l)
  else if (design === 'classic') classic(ctx, t, l)
  else bold(ctx, t, l)
  ctx.restore()
}

type L = ReturnType<typeof lines>
const P = 64 // padding

/** Dark card, an accent arc on the right, the number in the dot font. */
function modern(ctx: CanvasRenderingContext2D, t: Tokens, l: L) {
  ctx.fillStyle = t.surface
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  // Two rings of the accent, cut off by the right edge.
  ctx.strokeStyle = t.accent
  ctx.lineWidth = 56
  ctx.beginPath()
  ctx.arc(CARD_W + 40, CARD_H + 60, 360, 0, Math.PI * 2)
  ctx.stroke()
  ctx.globalAlpha = 0.35
  ctx.lineWidth = 18
  ctx.beginPath()
  ctx.arc(CARD_W + 40, CARD_H + 60, 470, 0, Math.PI * 2)
  ctx.stroke()
  ctx.globalAlpha = 1

  const gym = l.gym || APP_NAME
  const gymPx = fit(ctx, gym, 600, 44, (px) => `800 ${px}px ${t.display}`)
  text(ctx, gym, P, P + 36, { font: `800 ${gymPx}px ${t.display}`, color: t.text })
  text(ctx, 'MEMBER', CARD_W - P, P + 30, { font: `700 26px ${t.dot}`, color: t.accent, align: 'right', spacing: 4 })

  const namePx = fit(ctx, l.name, 640, 68, (px) => `800 ${px}px ${t.display}`, 32)
  text(ctx, l.name, P, 330, { font: `800 ${namePx}px ${t.display}`, color: t.text })
  text(ctx, l.no ? `No. ${l.no}` : 'ID pending', P, 410, { font: `700 ${l.no ? 72 : 44}px ${t.dot}`, color: l.no ? t.accent : t.muted })

  text(ctx, l.plan, P, CARD_H - P - 34, { font: `600 28px ${t.body}`, color: t.text })
  if (l.valid) text(ctx, l.valid, P, CARD_H - P + 4, { font: `500 24px ${t.body}`, color: t.muted })
  if (l.gym) text(ctx, APP_NAME, CARD_W - P, CARD_H - P + 4, { font: `600 22px ${t.body}`, color: t.muted, align: 'right' })
}

/** Paper card with a thin inset frame and centred lines, like a printed pass. */
function classic(ctx: CanvasRenderingContext2D, t: Tokens, l: L) {
  ctx.fillStyle = t.paper
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  ctx.strokeStyle = t.paperFg
  ctx.globalAlpha = 0.8
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.roundRect(28, 28, CARD_W - 56, CARD_H - 56, 22)
  ctx.stroke()
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(40, 40, CARD_W - 80, CARD_H - 80, 14)
  ctx.stroke()
  ctx.globalAlpha = 1

  const cx = CARD_W / 2
  const gym = (l.gym || APP_NAME).toUpperCase()
  const gymPx = fit(ctx, gym, 760, 40, (px) => `800 ${px}px ${t.display}`)
  text(ctx, gym, cx, 126, { font: `800 ${gymPx}px ${t.display}`, color: t.paperFg, align: 'center', spacing: 6 })
  // Rule with the accent dot in the middle.
  ctx.fillStyle = t.paperFg
  ctx.globalAlpha = 0.5
  ctx.fillRect(cx - 260, 160, 220, 2)
  ctx.fillRect(cx + 40, 160, 220, 2)
  ctx.globalAlpha = 1
  ctx.fillStyle = t.accent
  ctx.beginPath()
  ctx.arc(cx, 161, 9, 0, Math.PI * 2)
  ctx.fill()

  text(ctx, 'MEMBERSHIP CARD', cx, 214, { font: `600 22px ${t.body}`, color: t.paperFg, align: 'center', spacing: 5, alpha: 0.7 })
  const namePx = fit(ctx, l.name, 800, 64, (px) => `800 ${px}px ${t.display}`, 30)
  text(ctx, l.name, cx, 320, { font: `800 ${namePx}px ${t.display}`, color: t.paperFg, align: 'center' })
  text(ctx, l.no ? `No. ${l.no}` : 'ID pending', cx, 396, { font: `700 ${l.no ? 68 : 42}px ${t.dot}`, color: t.paperFg, align: 'center', alpha: l.no ? 1 : 0.6 })

  text(ctx, l.plan, 84, CARD_H - 92, { font: `600 26px ${t.body}`, color: t.paperFg })
  if (l.valid) text(ctx, l.valid, 84, CARD_H - 60, { font: `500 22px ${t.body}`, color: t.paperFg, alpha: 0.7 })
  if (l.gym) text(ctx, APP_NAME, CARD_W - 84, CARD_H - 60, { font: `600 22px ${t.body}`, color: t.paperFg, align: 'right', alpha: 0.7 })
}

/** Accent card with the member number huge across the back. */
function bold(ctx: CanvasRenderingContext2D, t: Tokens, l: L) {
  ctx.fillStyle = t.accent
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  // Diagonal stripes in the corner.
  ctx.save()
  ctx.globalAlpha = 0.12
  ctx.fillStyle = t.accentFg
  for (let i = 0; i < 8; i++) {
    ctx.beginPath()
    ctx.moveTo(CARD_W - 420 + i * 60, 0)
    ctx.lineTo(CARD_W - 390 + i * 60, 0)
    ctx.lineTo(CARD_W - 690 + i * 60, CARD_H)
    ctx.lineTo(CARD_W - 720 + i * 60, CARD_H)
    ctx.fill()
  }
  ctx.restore()
  // Big number behind everything.
  if (l.no) {
    const bigPx = fit(ctx, l.no, CARD_W - 80, 420, (px) => `900 ${px}px ${t.dot}`, 120)
    text(ctx, l.no, CARD_W - 30, CARD_H - 40, { font: `900 ${bigPx}px ${t.dot}`, color: t.accentFg, align: 'right', alpha: 0.14 })
  }

  // Black band across the top with the gym name.
  ctx.fillStyle = t.accentFg
  ctx.fillRect(0, 0, CARD_W, 120)
  const gym = (l.gym || APP_NAME).toUpperCase()
  const gymPx = fit(ctx, gym, 700, 44, (px) => `900 ${px}px ${t.display}`)
  text(ctx, gym, P, 78, { font: `900 ${gymPx}px ${t.display}`, color: t.accent, spacing: 2 })
  text(ctx, 'MEMBER', CARD_W - P, 74, { font: `700 26px ${t.dot}`, color: t.accent, align: 'right', spacing: 4 })

  const name = l.name.toUpperCase()
  const namePx = fit(ctx, name, CARD_W - 2 * P, 84, (px) => `900 ${px}px ${t.display}`, 34)
  text(ctx, name, P, 280, { font: `900 ${namePx}px ${t.display}`, color: t.accentFg })
  text(ctx, l.no ? `No. ${l.no}` : 'ID pending', P, 360, { font: `700 ${l.no ? 64 : 46}px ${t.dot}`, color: t.accentFg })

  text(ctx, l.plan, P, CARD_H - P - 30, { font: `700 28px ${t.body}`, color: t.accentFg })
  if (l.valid) text(ctx, l.valid, P, CARD_H - P + 6, { font: `500 24px ${t.body}`, color: t.accentFg, alpha: 0.8 })
  if (l.gym) text(ctx, APP_NAME, CARD_W - P, CARD_H - P + 6, { font: `600 22px ${t.body}`, color: t.accentFg, align: 'right', alpha: 0.8 })
}
