import { describe, expect, it } from 'vitest'
import { menuPosition } from '@/components/shared/menuPosition'

const view = { width: 360, height: 740 }
const trigger = (left: number, top: number, width = 112) => ({ left, top, width, right: left + width, bottom: top + 48 })

describe('menuPosition on a 360x740 phone', () => {
  it('keeps the margin at the left edge and grows past the trigger', () => {
    const p = menuPosition(trigger(0, 100), { width: 200, height: 400 }, view)
    expect(p).toMatchObject({ left: 16, minWidth: 112, maxWidth: 328, above: false, top: 152, maxHeight: 572 })
  })

  it('pulls a list at the right edge back inside the screen', () => {
    const p = menuPosition(trigger(236, 100), { width: 200, height: 400 }, view)
    expect(p.left).toBe(360 - 16 - 200)
  })

  it('lines up with the trigger\'s right edge when asked', () => {
    expect(menuPosition(trigger(200, 100), { width: 200, height: 100 }, view, 'right').left).toBe(112)
  })

  it('opens upward near the bottom and scrolls within the room above', () => {
    const p = menuPosition(trigger(16, 640), { width: 200, height: 900 }, view)
    expect(p).toMatchObject({ above: true, bottom: 104, top: undefined, maxHeight: 620 })
  })

  it('is never wider than the screen less its margins', () => {
    const p = menuPosition(trigger(16, 100), { width: 900, height: 100 }, view)
    expect(p).toMatchObject({ left: 16, maxWidth: 328 })
  })
})
