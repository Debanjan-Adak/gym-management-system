import { MARKR_LOGO } from './brand'

// A plain A4 PDF made in the browser (jspdf, loaded only when a PDF is made): a title, text, simple tables, and a
// "Generated using markr. Intelligence" footer on every page. Used by the markr. chat and the staff pay slip.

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

async function logoData() {
  try {
    const blob = await (await fetch(MARKR_LOGO)).blob()
    const url = await new Promise<string>((ok, no) => {
      const r = new FileReader()
      r.onload = () => ok(String(r.result))
      r.onerror = no
      r.readAsDataURL(blob)
    })
    const img = new Image()
    img.src = url
    await img.decode()
    return { url, ratio: img.width / img.height }
  } catch {
    return null
  }
}

export async function makePdf(title: string, subtitle: string | null, blocks: PdfBlock[]): Promise<Blob> {
  const [{ jsPDF }, logo] = await Promise.all([import('jspdf'), logoData()])
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const M = 16
  const bottom = H - 22
  let y = M

  const ensure = (h: number) => {
    if (y + h > bottom) {
      doc.addPage()
      y = M
    }
  }
  const para = (s: string, size: number, opts: { bold?: boolean; gray?: boolean; gap?: number } = {}) => {
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    doc.setTextColor(opts.gray ? 110 : 20)
    const lh = size * 0.45
    for (const line of doc.splitTextToSize(clean(s), W - 2 * M) as string[]) {
      ensure(lh)
      doc.text(line, M, y + lh * 0.8)
      y += lh
    }
    y += opts.gap ?? 2
  }

  para(title, 18, { bold: true, gap: 1 })
  if (subtitle) para(subtitle, 10, { gray: true, gap: 4 })

  for (const b of blocks) {
    if (b.kind === 'heading') { y += 2; para(b.text, 13, { bold: true }) }
    else if (b.kind === 'text') para(b.text, 10.5, { gray: b.muted, gap: 3 })
    else {
      if (b.title) { y += 2; para(b.title, 12, { bold: true, gap: 1 }) }
      const n = Math.max(1, b.columns.length)
      const cw = (W - 2 * M) / n
      const row = (cells: string[], bold: boolean) => {
        doc.setFont('helvetica', bold ? 'bold' : 'normal')
        doc.setFontSize(9)
        const wrapped = cells.map((c) => doc.splitTextToSize(clean(c), cw - 3) as string[])
        const h = Math.max(...wrapped.map((w) => w.length)) * 4 + 2.5
        if (y + h > bottom) {
          doc.addPage()
          y = M
          if (!bold) row(b.columns, true) // repeat the header on the new page
        }
        doc.setFont('helvetica', bold ? 'bold' : 'normal')
        doc.setFontSize(9)
        doc.setTextColor(bold ? 90 : 20)
        wrapped.forEach((w, i) => w.forEach((line, j) => doc.text(line, M + i * cw + 1, y + 4 + j * 4)))
        y += h
        doc.setDrawColor(220)
        doc.line(M, y, W - M, y)
      }
      row(b.columns, true)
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
    doc.text(`Generated using markr. Intelligence · ${stamp}${pages > 1 ? ` · Page ${p} of ${pages}` : ''}`, M, H - 10)
    if (logo) {
      const h = 6
      doc.addImage(logo.url, 'PNG', W - M - h * logo.ratio, H - 14.5, h * logo.ratio, h, 'markr', 'FAST')
    }
  }
  return doc.output('blob')
}
