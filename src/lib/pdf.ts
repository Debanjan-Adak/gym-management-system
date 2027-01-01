import { markrImage } from './brand'

// --accent from tokens.css, fixed: a document on white paper is the same orange in every theme.
const ORANGE = '#ff7a1a'

/** The wordmark in orange, drawn large so it stays sharp in print. Null when it cannot be drawn. */
async function orangeMark() {
  try {
    const mark = await markrImage(360)
    const img = new Image()
    img.src = mark.url
    await img.decode()
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height })
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    ctx.globalCompositeOperation = 'source-in' // keep the letters' shape, change only the colour
    ctx.fillStyle = ORANGE
    ctx.fillRect(0, 0, c.width, c.height)
    return { url: c.toDataURL('image/png'), ratio: mark.ratio }
  } catch { return null }
}

// A plain A4 PDF made in the browser (jspdf, loaded only when a PDF is made): a title, text, simple tables, and a
// "Generated using markr." footer on every page. Used by bills, the staff pay slip and the markr. chat (which keeps
// "markr. Intelligence").

export type PdfBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'text'; text: string; muted?: boolean }
  | { kind: 'table'; title?: string; columns: string[]; rows: (string | number | null)[][] }

// The built-in PDF font has no rupee sign; other characters outside its set become plain ones.
function clean(s: string) {
  return s
    .replace(/₹\s?/g, 'Rs ')
    .replace(/[   ]/g, ' ')
    .replace(/[^\x20-\x7e -ÿ–—‘’“”•…\n]/g, '')
}

/** Markdown from the AI as plain lines: no #, **, or backticks; bullets kept. */
export function plainText(md: string) {
  return md
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .trim()
}

/** An image link as a data URL with its width/height ratio, for the PDF. Null when it cannot be read (no CORS, offline). */
async function loadLogo(url: string): Promise<{ url: string; ratio: number; format: 'PNG' | 'JPEG' } | null> {
  try {
    const blob = await (await fetch(url)).blob()
    const data = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(blob) })
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = data })
    const ratio = img.width / img.height
    if (blob.type !== 'image/webp') return { url: data, ratio, format: blob.type === 'image/jpeg' ? 'JPEG' : 'PNG' }
    // jsPDF is not given WebP: redraw it as PNG.
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height })
    c.getContext('2d')!.drawImage(img, 0, 0)
    return { url: c.toDataURL('image/png'), ratio, format: 'PNG' }
  } catch { return null }
}

/** opts.logoUrl: the gym's logo, drawn top left with the title beside it. opts.wordmark: a large orange markr. top
 *  right, in place of the small one in the footer. */
export async function makePdf(title: string, subtitle: string | null, blocks: PdfBlock[], opts: { logoUrl?: string | null; wordmark?: boolean } = {}): Promise<Blob> {
  const [{ jsPDF }, logo, gymLogo] = await Promise.all([import('jspdf'), opts.wordmark ? orangeMark() : markrImage().catch(() => null), opts.logoUrl ? loadLogo(opts.logoUrl) : null])
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const M = 16
  const bottom = H - 22
  let y = M
  // The top right wordmark's size; the title keeps clear of it.
  const markH = 12
  const markW = opts.wordmark && logo ? markH * logo.ratio : 0
  if (markW && logo) doc.addImage(logo.url, 'PNG', W - M - markW, M, markW, markH, 'markr', 'FAST')

  const ensure = (h: number) => {
    if (y + h > bottom) {
      doc.addPage()
      y = M
    }
  }
  const para = (s: string, size: number, opts: { bold?: boolean; gray?: boolean; gap?: number; width?: number } = {}) => {
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    doc.setTextColor(opts.gray ? 110 : 20)
    const lh = size * 0.45
    for (const line of doc.splitTextToSize(clean(s), opts.width ?? W - 2 * M) as string[]) {
      ensure(lh)
      doc.text(line, M, y + lh * 0.8)
      y += lh
    }
    y += opts.gap ?? 2
  }

  if (gymLogo) {
    const h = 18
    const w = Math.min(h * gymLogo.ratio, 40)
    doc.addImage(gymLogo.url, gymLogo.format, M, M, w, w / gymLogo.ratio, 'gym-logo', 'FAST')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(18)
    doc.setTextColor(20)
    const lines = doc.splitTextToSize(clean(title), W - 2 * M - w - 5 - (markW && markW + 5)) as string[]
    const block = Math.max(h, lines.length * 8.1)
    lines.forEach((line, i) => doc.text(line, M + w + 5, M + (block - lines.length * 8.1) / 2 + i * 8.1 + 6.3))
    y = M + block + 4
  } else {
    para(title, 18, { bold: true, gap: 1, width: W - 2 * M - (markW && markW + 5) })
    if (markW) y = Math.max(y, M + markH + 4)
  }
  if (subtitle) para(subtitle, 10, { gray: true, gap: 4 })

  for (const b of blocks) {
    if (b.kind === 'heading') { y += 2; para(b.text, 13, { bold: true }) }
    else if (b.kind === 'text') para(b.text, 10.5, { gray: b.muted, gap: 3 })
    else {
      if (b.title) { y += 2; para(b.title, 12, { bold: true, gap: 1 }) }
      const n = Math.max(1, b.columns.length)
      const cw = (W - 2 * M) / n
      const headed = b.columns.some(Boolean) // a table of label and figure pairs has no header
      const row = (cells: string[], bold: boolean) => {
        doc.setFont('helvetica', bold ? 'bold' : 'normal')
        doc.setFontSize(9)
        const wrapped = cells.map((c) => doc.splitTextToSize(clean(c), cw - 3) as string[])
        const h = Math.max(...wrapped.map((w) => w.length)) * 4 + 2.5
        if (y + h > bottom) {
          doc.addPage()
          y = M
          if (!bold && headed) row(b.columns, true) // repeat the header on the new page
        }
        doc.setFont('helvetica', bold ? 'bold' : 'normal')
        doc.setFontSize(9)
        doc.setTextColor(bold ? 90 : 20)
        wrapped.forEach((w, i) => w.forEach((line, j) => doc.text(line, M + i * cw + 1, y + 4 + j * 4)))
        y += h
        doc.setDrawColor(220)
        doc.line(M, y, W - M, y)
      }
      if (headed) row(b.columns, true)
      if (b.rows.length === 0) para('Nothing found', 9.5, { gray: true })
      for (const r of b.rows) row(r.map((c) => (c === null ? '–' : String(c))), false)
      y += 4
    }
  }

  // Footer on every page.
  const stamp = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }).format(new Date())
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    doc.setDrawColor(200)
    doc.line(M, H - 16, W - M, H - 16)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(110)
    doc.text(`Generated using ${title === 'markr. Intelligence' ? title : 'markr.'} · ${stamp}${pages > 1 ? ` · Page ${p} of ${pages}` : ''}`, M, H - 10)
    if (logo && !opts.wordmark) {
      const h = 5
      doc.addImage(logo.url, 'PNG', W - M - h * logo.ratio, H - 14.5, h * logo.ratio, h, 'markr', 'FAST')
    }
  }
  return doc.output('blob')
}
