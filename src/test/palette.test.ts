/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TONE } from '@/components/shared/StatTile'
const tokens = readFileSync('src/styles/tokens.css', 'utf8')
const SIX = ['orange', 'lilac', 'pink', 'yellow', 'blue', 'brown']

describe('tile palette', () => {
  it('defines the six reference colours once', () => {
    for (const c of SIX) expect(tokens.match(new RegExp(`--ref-${c}: #[0-9a-f]{6};`, 'g'))).toHaveLength(1)
  })
  it('points every legacy tile token at the palette', () => {
    for (const t of ['sand', 'lime', 'cyan', 'coral', 'blue', 'lilac']) expect(tokens).toMatch(new RegExp(`--tile-${t}: var\\(--ref-`))
  })
  it('every TONE is a palette colour, red/accent alert, or the old dark paper', () => {
    for (const [name, cls] of Object.entries(TONE)) {
      if (['red', 'accent', 'paper'].includes(name)) continue
      expect(cls, name).toMatch(/--ref-|--occ-low-bg|--dusk-|bg-money-tile/)
    }
  })
})
