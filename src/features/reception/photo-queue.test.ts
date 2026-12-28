import { describe, expect, it, vi } from 'vitest'
import { keptUpload, missingPhoto, nextAfter } from './photo-queue'

const m = (user_id: string, avatar_path: string | null, member_class = 'ACTIVE') => ({ user_id, avatar_path, member_class })

describe('members without a photo', () => {
  it('keeps active members with none, newest first', () => {
    const joined = new Map([['a', '2026-01-01'], ['b', '2026-05-01'], ['d', '2026-09-01']])
    const rows = [m('a', ''), m('b', null), m('c', 'members/c/x.webp'), m('d', null, 'EXPIRED')]
    expect(missingPhoto(rows, joined).map((r) => r.user_id)).toEqual(['b', 'a'])
  })
  it('goes on to the next one, round to the top, and stops at the last', () => {
    expect(nextAfter(['a', 'b', 'c'], 'b')).toBe('c')
    expect(nextAfter(['a', 'b', 'c'], 'c')).toBe('a')
    expect(nextAfter(['a'], 'a')).toBeNull()
  })
})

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
