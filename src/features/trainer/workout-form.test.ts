import { describe, expect, it } from 'vitest'
import { missing, sendTo, startingRow, step, suggestTitle } from './workout-form'

const row = (exercise_name: string, sets = '3', reps = '10', weight_kg = '') => ({ exercise_name, sets, reps, weight_kg })
const saved = (member: string, name: string, weight: number) => ({ member_user_id: member, workout_exercises: [{ exercise_name: name, exercise_order: 1, sets: 4, reps: '8', weight_kg: weight }] })
const list = [{ name: 'Squat', muscle_group: 'Legs', unit: 'WEIGHT_REPS' }, { name: 'Bench press', muscle_group: 'Chest', unit: 'WEIGHT_REPS' }, { name: 'Plank', muscle_group: 'Core', unit: 'TIME' }]

describe('startingRow', () => {
  it('uses what the same client was last given, not another client', () => {
    const past = [saved('b', 'Squat', 100), saved('a', 'squat', 60), saved('a', 'Squat', 50)]
    expect(startingRow('Squat', 'WEIGHT_REPS', 'a', past)).toEqual(row('Squat', '4', '8', '60'))
  })
  it('falls back to a sensible start', () => {
    expect(startingRow('Squat', 'WEIGHT_REPS', 'a', [])).toEqual(row('Squat'))
    expect(startingRow('Plank', 'TIME', 'a', []).reps).toBe('30 sec')
  })
})

it('names the workout from its muscle groups', () => {
  expect(suggestTitle([row('Squat')], list)).toBe('Legs')
  expect(suggestTitle([row('Bench press'), row('Squat')], list)).toBe('Chest and legs')
  expect(suggestTitle([row('Bench press'), row('Squat'), row('Plank')], list)).toBe('Full body')
  expect(suggestTitle([row('My own move')], list)).toBe('Workout')
})

it('steps numbers and keeps the words after them', () => {
  expect(step('3', 1, 1)).toBe('4')
  expect(step('1', -1, 1)).toBeNull()
  expect(step('30 sec', 1, 1)).toBe('35 sec')
  expect(step('8-12', 1, 1)).toBeNull()
  expect(step('', 2.5, 0)).toBe('2.5')
  expect(step('2.5', -2.5, 0)).toBe('')
  expect(step('', -2.5, 0)).toBeNull()
})

it('says what is still missing', () => {
  expect(missing([], 'Legs')).toBe('Add an exercise')
  expect(missing([row('Squat', '0')], 'Legs')).toBe('Check the numbers for Squat')
  expect(missing([row('Squat', '3', '8-12', '42.5')], 'Legs')).toBeNull()
})

it('a draft saved for one client never goes to anyone else', () => {
  expect(sendTo(['b'], ['a'], 'a')).toEqual([])
  expect(sendTo(['b', 'c'], ['a', 'b'], 'a')).toEqual([])
  expect(sendTo(['a', 'b'], ['a', 'b'], 'a')).toEqual(['a'])
})

it('the only client needs no picking, and people who left are dropped', () => {
  expect(sendTo(['a'], [])).toEqual(['a'])
  expect(sendTo(['a', 'b'], ['b', 'gone'])).toEqual(['b'])
  expect(sendTo(['a', 'b'], [])).toEqual([])
})
