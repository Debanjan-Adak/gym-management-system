import { expect, it } from 'vitest'
import { nextHealthStep } from './health-next'
import type { HealthRow } from './health-questions'

// Every required answer given, every optional one empty.
const row = {
  occupation: 'Teacher', emergency_name: 'Ravi', emergency_phone: '+919876500000', joining_date: '2026-11-08',
  trainer_preference: null, training_experience: null, medical_conditions: [], medical_other: null, medication: null,
  exercise_restrictions: null, previous_surgery: null, injury_history: null, joint_pain: null, allergies: null,
  under_medical_supervision: false, medical_clearance: false, sleep_hours: 7, sleep_quality: 'GOOD', water_litres: 0, stress: 'LOW',
  activity: 'MODERATE', smoking: false, alcohol: false, diet: 'VEG', diet_other: null, sports: null, goals: ['GENERAL'],
  target_weight_kg: null, goal_timeline: null, expectations: null, height_cm: 162, weight_kg: 64, body_fat_pct: null, waist_cm: null,
} as unknown as HealthRow

const DOB = '1998-04-12'

it('asks for the whole form when there is none', () => {
  expect(nextHealthStep(null, null)).toBe('form')
})

it('ignores optional answers and what the gym measures', () => {
  expect(nextHealthStep(row, DOB)).toBeNull()
})

it('asks for the birthday once the required answers are in', () => {
  expect(nextHealthStep(row, null)).toBe('birthday')
})

it('names the section of a missing required answer, before the birthday', () => {
  expect(nextHealthStep({ ...row, height_cm: null as unknown as number }, null)).toBe('body')
  expect(nextHealthStep({ ...row, diet: 'OTHER' }, DOB)).toBe('lifestyle')
})
