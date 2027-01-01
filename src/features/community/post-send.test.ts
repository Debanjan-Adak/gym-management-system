import { describe, expect, it, vi } from 'vitest'
import { PhotoNotAttached, photoReason, sendPost, type PostDeps } from './post-send'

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

describe('why a photo did not go', () => {
  const failed = (e: unknown) => sendPost(deps({ upload: vi.fn().mockRejectedValue(e) }), file).catch((x: Error) => x.message)
  it('says the real reason and that the post is up', async () => {
    expect(await failed(new Error('Image storage is not set up yet'))).toBe('The post is up, the photo is not: Image storage is not set up yet.')
  })
  it('puts it in plain words', () => {
    expect(photoReason(new TypeError('Failed to fetch'))).toBe('no connection to the photo store')
    expect(photoReason({ code: '', message: 'TypeError: Failed to fetch' })).toBe('no connection to the photo store')
    expect(photoReason(new Error('Insufficient permissions'))).toBe('you are not allowed to add a photo here')
    expect(photoReason({ code: '42501', message: 'Not authorized' })).toBe('you are not allowed to add a photo here')
    expect(photoReason({ code: '22023', message: 'The image path must start with the post id' })).toBe('The image path must start with the post id')
    expect(photoReason({ code: 'XX000', message: 'relation "x" does not exist' })).toBe('it could not be saved')
    expect(photoReason(undefined)).toBe('it could not be saved')
  })
})
