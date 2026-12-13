/** The canvas as a PNG blob. */
export async function canvasPng(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'))
  if (!blob) throw new Error('Could not make the image')
  return blob
}

/** Opens the phone's share sheet with the file (and text) where the browser can share files; otherwise downloads
 *  the file. Returns what happened, so a caller can follow a download with a wa.me link. */
export async function shareOrDownload(blob: Blob, name: string, opts: { title: string; text?: string }): Promise<'shared' | 'cancelled' | 'downloaded'> {
  const file = new File([blob], name, { type: blob.type })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: opts.title, ...(opts.text ? { text: opts.text } : {}) })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled' // the share sheet was closed
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
  return 'downloaded'
}
