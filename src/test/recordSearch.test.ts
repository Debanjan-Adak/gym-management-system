import { describe, expect, it } from 'vitest'
import { searchExercises } from '@/features/member/record-search'

const list = [
  { name: 'Incline Bench Press', muscle_group: 'Chest' },
  { name: 'Leg Press', muscle_group: 'Legs' },
  { name: 'Plank', muscle_group: null },
]
const names = (q: string) => searchExercises(list, q).map((e) => e.name)

describe('searchExercises', () => {
  it('matches every word in any order over name and muscle group, case ignored', () => {
    expect(names('PRESS chest')).toEqual(['Incline Bench Press'])
    expect(names('press')).toEqual(['Incline Bench Press', 'Leg Press'])
    expect(names('press plank')).toEqual([])
  })
  it('keeps everything for an empty box', () => {
    expect(names('  ')).toHaveLength(3)
  })
})
