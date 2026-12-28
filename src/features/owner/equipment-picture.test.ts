import { describe, expect, it } from 'vitest'
import { equipmentKind, equipmentNumbers, equipmentStock } from './equipment-picture'

describe('equipment pictures', () => {
  it('finds the shipped picture by name, then by category', () => {
    const cases: [string, string | null, string | null][] = [
      ['Treadmill 2', null, '/equipment/treadmill.webp'],
      ['Spin bike', null, '/equipment/cycling.webp'],
      ['Elliptical', 'Cardio', '/equipment/cross-trainer.webp'],
      ['Concept2', 'Rowing', '/equipment/rowing.webp'],
      ['Flat bench press', null, '/equipment/flat-bench.webp'],
      ['Shoulder press', null, '/equipment/overhead-press.webp'],
      ['Leg press', null, '/equipment/leg-press.webp'],
      ['Lat pull down', null, '/equipment/lat-pulldown.webp'],
      ['Pec deck', null, '/equipment/chest-fly.webp'],
      ['Cable crossover', null, '/equipment/cable-crossover.webp'],
      ['Smith machine', null, '/equipment/smith.webp'],
      ['Assisted pull up', null, '/equipment/assisted-pullup.webp'],
      ['Seated calf raise', null, '/equipment/calf-raise.webp'],
      ['Hip abductor', null, '/equipment/hip-machine.webp'],
      ['Dumbbells 2 to 20 kg', 'Free weights', null],
      ['Water cooler', null, null],
    ]
    for (const [name, category, src] of cases) expect([name, equipmentStock(name, category)]).toEqual([name, src])
  })
  it('gives each kind an icon when there is no picture', () => {
    expect(['Treadmill', 'Exercise cycle', 'Preacher bench', 'Dumbbells', 'Cable station', 'Chest press', 'Rower', 'Fan'].map((n) => equipmentKind(n, null)))
      .toEqual(['treadmill', 'cycle', 'bench', 'dumbbell', 'cable', 'press', 'rowing', 'other'])
  })
  it('numbers machines that share a name, oldest first, and leaves single ones alone', () => {
    const n = equipmentNumbers([
      { id: 'b', name: 'treadmill ', created_at: '2026-02-01' },
      { id: 'a', name: 'Treadmill', created_at: '2026-01-01' },
      { id: 'c', name: 'Rower', created_at: '2026-01-01' },
    ])
    expect([n.get('a'), n.get('b'), n.get('c')]).toEqual([1, 2, undefined])
  })
})
