import { describe, expect, it, vi } from 'vitest'
import { keptUpload } from './photo-queue'

describe('a photo uploaded before the save', () => {
  const blob = new Blob(['x'])
  it('uploads once, so a second try reuses it', async () => {
    const upload = vi.fn().mockResolvedValue('members/r/1.webp')
    const kept = keptUpload(upload, vi.fn())
    kept.set(blob)
    await kept.key()
    expect(await kept.key()).toBe('members/r/1.webp')
    expect(upload).toHaveBeenCalledTimes(1)
  })
  it('removes the unused upload on a retake', async () => {
    const remove = vi.fn()
    const kept = keptUpload(vi.fn().mockResolvedValue('members/r/1.webp'), remove)
    kept.set(blob)
    await kept.key()
    kept.set(null)
    expect(remove).toHaveBeenCalledWith('members/r/1.webp')
  })
  it('never removes a photo that was saved', async () => {
    const remove = vi.fn()
    const kept = keptUpload(vi.fn().mockResolvedValue('members/r/1.webp'), remove)
    kept.set(blob)
    await kept.key()
    kept.used()
    kept.set(blob)
    expect(remove).not.toHaveBeenCalled()
  })
  it('uploads again after a failed upload', async () => {
    const upload = vi.fn().mockRejectedValueOnce(new Error('no net')).mockResolvedValue('members/r/2.webp')
    const kept = keptUpload(upload, vi.fn())
    kept.set(blob)
    await expect(kept.key()).rejects.toThrow('no net')
    expect(await kept.key()).toBe('members/r/2.webp')
  })
})
