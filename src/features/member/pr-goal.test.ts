import { expect, it } from 'vitest'
import type { Pr } from './pr-api'
import { formatGoal, goalOf } from './pr-goal'

const pr = (v: Partial<Pr>): Pr => ({ id: 'r', exercise_id: 'e', weight_kg: null, reps: null, duration_seconds: null, distance_m: null, achieved_on: '2026-12-01', note: null, goal: null, ...v })

it('says how far the best record is from the goal', () => {
  expect(goalOf('WEIGHT_REPS', [pr({ weight_kg: 50 }), pr({ weight_kg: 55, reps: 5, goal: 60 })])).toEqual({ goal: 60, measure: 'weight_kg', left: 5, reached: false })
  expect(goalOf('WEIGHT_REPS', [pr({ weight_kg: 62.5 }), pr({ weight_kg: 55, goal: 60 })])?.reached).toBe(true)
  expect(goalOf('WEIGHT_REPS', [pr({ weight_kg: 55 })])).toBeNull()
})

it('keeps a reps goal in reps after a weighted record is added', () => {
  expect(goalOf('WEIGHT_REPS', [pr({ weight_kg: 10, reps: 5 }), pr({ reps: 12, goal: 15 })])).toMatchObject({ measure: 'reps', left: 3 })
})

it('words a goal in its own measure', () => {
  expect([formatGoal('weight_kg', 60), formatGoal('reps', 1), formatGoal('duration_seconds', 120), formatGoal('distance_m', 5000)]).toEqual(['60 kg', '1 rep', '2 min 00 s', '5 km'])
})
