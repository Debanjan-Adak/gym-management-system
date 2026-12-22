/** Upload ceiling with room to spare under the server's 5 MB limit. */
const TARGET_BYTES = 1.5 * 1024 * 1024
const MIN_SIDE = 240

/** What a photo picker accepts. HEIC is listed so iPhones offer it; browsers that can't read it get a clear message. */
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif'

export type ImageErrorCode = 'not-image' | 'heic' | 'too-big'

/** A photo problem with a message that is safe to show as is. */
export class ImageError extends Error {
  readonly code: ImageErrorCode
  constructor(code: ImageErrorCode) {
    super(MESSAGES[code])
    this.name = 'ImageError'
    this.code = code
  }
}

const MESSAGES: Record<ImageErrorCode, string> = {
  'not-image': "That file isn't a photo. Pick a JPG or PNG.",
  heic: "iPhone HEIC photos can't be read here. In Settings › Camera › Formats pick Most Compatible, or send a screenshot.",
  'too-big': "That photo is too large to send even after shrinking. Pick a smaller one or take a screenshot.",
}

const isHeic = (file: Blob & { name?: string }) => /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name ?? '')

/** The sizes and qualities to try, best first: three qualities at each side, the side shrinking by a quarter. */
export function attemptPlan(maxSide: number, quality: number): { side: number; quality: number }[] {
  const plan: { side: number; quality: number }[] = []
  for (let side = maxSide; side >= MIN_SIDE; side = Math.round(side * 0.75)) {
    for (const q of [quality, 0.7, 0.55]) plan.push({ side, quality: Math.min(q, quality) })
  }
  return plan
}

/** Scale that brings the long side to at most `side` px; never enlarges. */
export const fitScale = (width: number, height: number, side: number) => Math.min(1, side / Math.max(width, height))

async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  try {
    const b = await createImageBitmap(file, { imageOrientation: 'from-image' })
    return { source: b, width: b.width, height: b.height, close: () => b.close() }
  } catch {
    // Older browsers lack createImageBitmap options: try an <img>.
  }
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('decode'))
      el.src = url
    })
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} }
  } catch {
    throw new ImageError(isHeic(file) ? 'heic' : 'not-image')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Shrinks a photo in the browser before upload: the longest side becomes at most `maxSide` px, saved as WebP where
 *  the browser can write it, else JPEG.
 *  Quality and then size step down until it is under `maxBytes`. Throws an ImageError (message ready to show)
 *  when the file is not a readable photo or cannot get small enough. */
export async function prepareImage(file: Blob, { maxSide = 1600, maxBytes = TARGET_BYTES, quality = 0.82 } = {}): Promise<Blob> {
  const image = await decode(file)
  try {
    if (!image.width || !image.height) throw new ImageError('not-image')
    let canvasSide = 0
    let canvas: HTMLCanvasElement | null = null
    for (const step of attemptPlan(maxSide, quality)) {
      if (!canvas || step.side !== canvasSide) {
        const scale = fitScale(image.width, image.height, step.side)
        canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.width * scale))
        canvas.height = Math.max(1, Math.round(image.height * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new ImageError('not-image')
        ctx.fillStyle = '#fff' // transparent PNGs become white, not black, as JPEG (and WebP matches)
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(image.source, 0, 0, canvas.width, canvas.height)
        canvasSide = step.side
      }
      const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas!.toBlob(resolve, type, step.quality))
      // A browser that cannot write WebP (Safari) hands back a PNG instead: take JPEG there.
      let blob = await encode('image/webp')
      if (blob?.type !== 'image/webp') blob = await encode('image/jpeg')
      if (blob && blob.size <= maxBytes) return blob
    }
  } finally {
    image.close()
  }
  throw new ImageError('too-big')
}

/** Same as prepareImage, returned as a File so a picker can keep it and show a preview. */
export async function prepareImageFile(file: File, opts?: Parameters<typeof prepareImage>[1]): Promise<File> {
  const blob = await prepareImage(file, opts)
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + (blob.type === 'image/webp' ? '.webp' : '.jpg'), { type: blob.type })
}

/** Message for any photo failure: an ImageError's own words, otherwise the fallback. */
export const imageErrorMessage = (e: unknown, fallback = "Couldn't read that photo. Try another.") => (e instanceof ImageError ? e.message : fallback)

/** Kept for the upload functions: shrinks to `max` px and 1.5 MB. */
export const resizeImage = (file: Blob, max = 800, quality = 0.82) => prepareImage(file, { maxSide: max, quality })
