import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
vi.mock('./api', () => ({ useUserId: () => 'u' }))

import type { Pr } from './pr-api'
import { EMPTY, readDraft } from './record-fields'
import { newsOf } from './record-news'

const pr = (v: Partial<Pr>): Pr => ({ id: 'a', exercise_id: 'e', weight_kg: null, reps: null, duration_seconds: null, distance_m: null, achieved_on: '2026-12-01', note: null, goal: null, ...v })
const had = (p: Pr) => ({ best: p, prs: [p] })

describe('newsOf', () => {
  it('cheers a first record, a beaten best and a reached goal', () => {
    expect(newsOf('Squat', 'WEIGHT_REPS', pr({ weight_kg: 60 }))?.line).toBe('First record')
    expect(newsOf('Squat', 'WEIGHT_REPS', pr({ weight_kg: 60, reps: 5 }), had(pr({ weight_kg: 55, reps: 8 })))?.line).toBe('Was 55 kg × 8')
    expect(newsOf('Squat', 'WEIGHT_REPS', pr({ weight_kg: 70 }), had(pr({ weight_kg: 60, goal: 70 })))?.line).toBe('Goal reached')
  })
  it('stays quiet when the best stands', () => {
    expect(newsOf('Squat', 'WEIGHT_REPS', pr({ weight_kg: 60 }), had(pr({ weight_kg: 60 })))).toBeNull()
    expect(newsOf('Plank', 'TIME', pr({ duration_seconds: 50 }), had(pr({ duration_seconds: 95 })))).toBeNull()
  })
})

describe('readDraft', () => {
  it('reads each unit and says what is missing', () => {
    expect(readDraft('WEIGHT_REPS', { ...EMPTY, reps: '12' }, 'd')).toMatchObject({ weight_kg: null, reps: 12 })
    expect(readDraft('TIME', { ...EMPTY, min: '1', sec: '35' }, 'd')).toMatchObject({ duration_seconds: 95 })
    expect(readDraft('DISTANCE', { ...EMPTY, km: '5.2' }, 'd')).toMatchObject({ distance_m: 5200 })
    expect(readDraft('WEIGHT_REPS', EMPTY, 'd')).toBe('Enter a weight, the reps, or both.')
  })
})
