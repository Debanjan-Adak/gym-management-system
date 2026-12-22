import { describe, expect, it } from 'vitest'
import { CARD_COLOURS, cardColour } from './cardColour'

const ids = Array.from({ length: 100 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)

describe('cardColour', () => {
  it('gives one person the same colour every time', () => {
    for (const id of ids) expect(cardColour(id)).toBe(cardColour(id))
  })
  it('spreads people over all five colours', () => {
    expect(new Set(ids.map(cardColour))).toEqual(new Set(CARD_COLOURS))
  })
})
