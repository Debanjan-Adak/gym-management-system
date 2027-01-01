import { describe, expect, it, vi } from 'vitest'

const drawn: { s: string; x: number; y: number }[] = []
const images: { alias: string; x: number; y: number; h: number }[] = []
vi.mock('@/lib/brand', () => ({ markrImage: async () => ({ url: 'data:image/png;base64,AA', ratio: 4 }) }))
vi.mock('jspdf', () => ({
  jsPDF: class {
    internal = { pageSize: { getWidth: () => 210, getHeight: () => 297 } }
    setFont() {} setFontSize() {} setTextColor() {} setDrawColor() {} line() {} addPage() {} setPage() {}
    splitTextToSize(s: string) { return [s] }
    text(s: string, x: number, y: number) { drawn.push({ s, x, y }) }
    addImage(_u: string, _f: string, x: number, y: number, _w: number, h: number, alias: string) { images.push({ alias, x, y, h }) }
    getNumberOfPages() { return 1 }
    output() { return new Blob() }
  },
}))
import { makePdf } from '@/lib/pdf'

// The canvas used to turn the wordmark orange.
const fills: string[] = []
vi.stubGlobal('Image', class { src = ''; width = 192; height = 48; decode = async () => {} })
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, toDataURL: () => 'data:image/png;base64,BB', getContext: () => ({ drawImage() {}, set fillStyle(v: string) { fills.push(v) }, fillRect() {} }) }) })

const footer = () => drawn.find((d) => d.s.startsWith('Generated'))!.s

describe('the PDF', () => {
  it('signs bills and pay slips "Generated using markr."', async () => {
    drawn.length = 0
    await makePdf('Pay slip · Jan 2027', 'Diya', [])
    expect(footer()).toMatch(/^Generated using markr\. · /)
  })
  it('leaves the Ask markr. chat its own text', async () => {
    drawn.length = 0
    await makePdf('markr. Intelligence', 'q', [])
    expect(footer()).toMatch(/^Generated using markr\. Intelligence · /)
  })
  it('draws a large wordmark at the top right of a bill', async () => {
    images.length = 0
    await makePdf('Test Gym', null, [], { wordmark: true })
    expect(images).toEqual([{ alias: 'markr', x: 210 - 16 - 48, y: 16, h: 12 }])
    expect(fills).toEqual(['#ff7a1a'])
  })
})
