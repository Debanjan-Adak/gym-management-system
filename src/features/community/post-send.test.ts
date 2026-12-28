import { describe, expect, it, vi } from 'vitest'
import { PhotoNotAttached, sendPost, type PostDeps } from './post-send'

const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' })
const deps = (over: Partial<PostDeps> = {}): PostDeps => ({
  prepare: vi.fn().mockResolvedValue(new Blob(['y'])), create: vi.fn().mockResolvedValue('p1'),
  upload: vi.fn().mockResolvedValue('posts/p1/x.webp'), attach: vi.fn().mockResolvedValue(undefined), remove: vi.fn(), ...over,
})

describe('sending a post with a photo', () => {
  it('prepares the photo before the post exists', async () => {
    const d = deps({ prepare: vi.fn().mockRejectedValue(new Error('not a photo')) })
    await expect(sendPost(d, file)).rejects.toThrow('not a photo')
    expect(d.create).not.toHaveBeenCalled()
  })
  it('says which post is up when the photo fails', async () => {
    const d = deps({ upload: vi.fn().mockRejectedValue(new Error('net')) })
    await expect(sendPost(d, file)).rejects.toMatchObject({ postId: 'p1' })
    await expect(sendPost(deps({ upload: vi.fn().mockRejectedValue(new Error('net')) }), file)).rejects.toBeInstanceOf(PhotoNotAttached)
  })
  it('a retry attaches to the same post and never makes a second one', async () => {
    const d = deps()
    expect(await sendPost(d, file, 'p1')).toBe('p1')
    expect(d.create).not.toHaveBeenCalled()
    expect(d.attach).toHaveBeenCalledWith('p1', 'posts/p1/x.webp')
  })
  it('removes an upload that could not be attached', async () => {
    const d = deps({ attach: vi.fn().mockRejectedValue(new Error('no')) })
    await expect(sendPost(d, file)).rejects.toBeInstanceOf(PhotoNotAttached)
    expect(d.remove).toHaveBeenCalledWith('posts/p1/x.webp')
  })
  it('posts without a photo', async () => {
    const d = deps()
    await sendPost(d, null)
    expect(d.upload).not.toHaveBeenCalled()
  })
})
