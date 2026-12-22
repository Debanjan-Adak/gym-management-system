import { describe, expect, it } from 'vitest'
import { CARD_COLOURS, cardColour } from './cardColour'

const ids = Array.from({ length: 100 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)

describe('cardColour', () => {
  it('gives one person the same colour every time', () => {
    for (const id of ids) expect(cardColour(id)).toBe(cardColour(id))
  })
  it('uses the picked colour, and ignores one it does not know', () => {
    expect(cardColour(ids[0], 'pink')).toBe('--ref-pink')
    expect(cardColour(ids[0], 'green')).toBe(cardColour(ids[0]))
  })
  it('spreads people over all five colours', () => {
    expect(new Set(ids.map((id) => cardColour(id)))).toEqual(new Set(CARD_COLOURS))
  })
})
