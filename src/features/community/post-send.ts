export type PostDeps = {
  prepare: (file: File) => Promise<Blob>
  create: () => Promise<string>
  upload: (blob: Blob, postId: string) => Promise<string>
  attach: (postId: string, path: string) => Promise<void>
  remove: (path: string) => unknown
}

/** The post is live and its photo is not. Sending again with this `postId` adds the photo to that same post. */
export class PhotoNotAttached extends Error {
  readonly postId: string
  constructor(postId: string, cause?: unknown) {
    super(`The post is up, the photo is not: ${photoReason(cause)}.`)
    this.postId = postId
  }
}

/** What stopped the photo, in plain words. */
export function photoReason(e: unknown): string {
  const { code, message = '' } = (e ?? {}) as { code?: string; message?: string }
  if (/failed to fetch|networkerror|load failed/i.test(message)) return 'no connection to the photo store'
  if (code === '42501' || message === 'Insufficient permissions') return 'you are not allowed to add a photo here'
  // Our own errors and the database's worded ones read as they are; anything else is not for people.
  const worded = e instanceof Error || code === '22023' || code === 'P0001'
  return (worded && message.replace(/\.( Try again\.)?$/, '')) || 'it could not be saved'
}

/** The photo is made ready before the post exists, so a bad one posts nothing. */
export async function sendPost(deps: PostDeps, image: File | null, postId?: string): Promise<string> {
  const blob = image ? await deps.prepare(image) : null
  const id = postId ?? (await deps.create())
  if (!blob) return id
  let path: string | undefined
  try {
    path = await deps.upload(blob, id)
    await deps.attach(id, path)
  } catch (e) {
    if (path) void deps.remove(path)
    throw new PhotoNotAttached(id, e)
  }
  return id
}
