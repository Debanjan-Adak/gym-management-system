import { describe, expect, it } from 'vitest'
import { clampView, cropRect, CENTRED, START } from './crop'

describe('cropRect', () => {
  it('covers the frame from the middle without stretching', () => {
    expect(cropRect(2000, 1000, 500, 500, CENTRED)).toEqual({ sx: 500, sy: 0, sw: 1000, sh: 1000 })
    expect(cropRect(1000, 2000, 500, 1000, CENTRED)).toEqual({ sx: 0, sy: 0, sw: 1000, sh: 2000 })
  })
  it('starts a portrait from its top in any frame', () => {
    for (const [w, h] of [[1080, 400], [536, 900], [400, 400]]) expect(cropRect(900, 1600, w, h, START).sy).toBe(0)
    expect(cropRect(900, 1600, 1080, 400, { ...START, zoom: 2 }).sy).toBe(0)
  })
  it('zooms in about the same point and moves only as far as the photo goes', () => {
    expect(cropRect(1000, 1000, 500, 500, { zoom: 2, x: 0, y: 0 })).toEqual({ sx: 250, sy: 250, sw: 500, sh: 500 })
    expect(cropRect(1000, 1000, 500, 500, { zoom: 2, x: 1, y: -1 })).toEqual({ sx: 500, sy: 0, sw: 500, sh: 500 })
    expect(cropRect(1000, 1000, 500, 500, { zoom: 2, x: 9, y: -9 })).toEqual({ sx: 500, sy: 0, sw: 500, sh: 500 })
  })
  it('keeps the zoom between 1 and 3', () => {
    expect(clampView({ zoom: 0.2, x: 2, y: -2 })).toEqual({ zoom: 1, x: 1, y: -1 })
    expect(clampView({ zoom: 8, x: 0, y: 0 }).zoom).toBe(3)
  })
})
