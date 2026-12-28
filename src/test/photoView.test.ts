import { describe, expect, it } from 'vitest'
import { fitPhoto } from '@/components/shared/photo-fit'

describe('how large a photo opens', () => {
  it('fills the room, keeping its shape', () => expect(fitPhoto(800, 800, 328, 600)).toEqual({ width: 328, height: 328 }))
  it('is held by the height when tall', () => expect(fitPhoto(600, 1200, 328, 500)).toEqual({ width: 250, height: 500 }))
  it('never grows past a quarter over its own size', () => expect(fitPhoto(200, 100, 1000, 800)).toEqual({ width: 250, height: 125 }))
})
