/** A photo held until what it belongs to is saved. It is uploaded once, kept for the next try, and the upload is
 *  removed when another photo takes its place. */
export function keptUpload(upload: (blob: Blob, target: string) => Promise<string>, remove: (key: string) => unknown) {
  let blob: Blob | null = null
  let key: string | null = null
  return {
    set(next: Blob | null) {
      if (key) void remove(key)
      blob = next
      key = null
    },
    /** Saved: the upload is in use now and must not be removed. */
    used() {
      blob = null
      key = null
    },
    async key(target = '') {
      if (!blob) throw new Error('No photo taken')
      return (key ??= await upload(blob, target))
    },
  }
}
