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
  constructor(postId: string) {
    super('The post is up, the photo is not. Try the photo again')
    this.postId = postId
  }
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
  } catch {
    if (path) void deps.remove(path)
    throw new PhotoNotAttached(id)
  }
  return id
}
