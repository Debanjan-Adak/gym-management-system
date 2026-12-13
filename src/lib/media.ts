import { callFunction } from './supabase/functions'

// Images live in a public Cloudflare R2 bucket under random names. The media-upload Edge Function checks who may
// write what and hands back a short-lived upload link; the browser then sends the file straight to R2.
// Keys: posts/<post>/…, members/<member>/…, branding/…, equipment/…

export type MediaKind = 'post' | 'member' | 'branding' | 'equipment'

const base = (import.meta.env.VITE_MEDIA_URL ?? '').replace(/\/$/, '')
const R2_KEY = /^(posts|members|branding|equipment)\//

/** True when the path is an R2 key (older paths still point at Supabase Storage). */
export const isMediaKey = (path: string | null | undefined) => !!path && R2_KEY.test(path)

/** Public URL of an R2 key; app-shipped paths ("/equipment/x.webp") pass through. */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null
  if (path.startsWith('/')) return path
  return base ? `${base}/${path}` : null
}

type Prepared = { success: boolean; error?: string; key?: string; upload_url?: string }

/** Uploads an image and returns its key. target: the post id (post) or member id (member). */
export async function uploadImage(kind: MediaKind, blob: Blob, target?: string): Promise<string> {
  const { data } = await callFunction<Prepared>('media-upload', {
    asUser: true,
    body: { kind, target_id: target, content_type: blob.type, size: blob.size },
  })
  if (!data.success || !data.key || !data.upload_url) throw new Error(data.error ?? 'Upload could not be prepared')
  const put = await fetch(data.upload_url, { method: 'PUT', headers: { 'content-type': blob.type }, body: blob })
  if (!put.ok) throw new Error('The photo did not upload. Try again.')
  return data.key
}

/** Removes a replaced or no-longer-used image. Failures are ignored: an orphaned file only costs storage. */
export async function deleteImage(key: string | null | undefined) {
  if (!isMediaKey(key)) return
  await callFunction('media-upload', { asUser: true, body: { action: 'delete', key } })
}
