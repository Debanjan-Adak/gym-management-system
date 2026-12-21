/** Upload ceiling with room to spare under the server's 5 MB limit. */
const TARGET_BYTES = 1.5 * 1024 * 1024

/** Shrinks a photo in the browser before upload: the longest side becomes at most `max` px, saved as JPEG.
 *  A photo of any size is accepted: if it is still too heavy, quality and then size step down until it fits.
 *  Phone camera photos are several MB; this keeps uploads small on slow connections. */
export async function resizeImage(file: Blob, max = 800, quality = 0.82): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error('This photo format is not supported here (iPhone HEIC photos fail on some browsers). Pick a JPEG or PNG, or take a new photo.')
  })
  try {
    for (let side = max; side >= 240; side = Math.round(side * 0.75)) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Could not read the photo')
      ctx.fillStyle = '#fff' // transparent PNGs become white, not black, as JPEG
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      for (const q of [quality, 0.7, 0.55]) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', q))
        if (blob && blob.size <= TARGET_BYTES) return blob
      }
    }
  } finally {
    bitmap.close()
  }
  throw new Error('Could not read the photo')
}
