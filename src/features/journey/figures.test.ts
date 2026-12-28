import { describe, expect, it } from 'vitest'
import { journeyFigures, liftOf, recordFigure } from './figures'

const none = { today: '2026-12-28', since: null, visits: 0, streak: 0, yoga: false, lift: null, weights: [] }
const keys = (x: Partial<Parameters<typeof journeyFigures>[0]>) => journeyFigures({ ...none, ...x }).map((f) => f.key)

describe('journeyFigures', () => {
  it('leaves out everything missing or zero', () => {
    expect(journeyFigures(none)).toEqual([])
    expect(keys({ since: '2026-12-28' })).toEqual([])
    expect(keys({ weights: [70] })).toEqual([])
    expect(keys({ weights: [70, 72, 70] })).toEqual([])
  })
  it('counts days for the first two weeks, then whole weeks', () => {
    expect(journeyFigures({ ...none, since: '2026-12-27' })[0]).toMatchObject({ value: '1', unit: 'day', label: 'since joining' })
    expect(journeyFigures({ ...none, since: '2026-12-15' })[0]).toMatchObject({ value: '13', unit: 'days' })
    expect(journeyFigures({ ...none, since: '2026-10-01' })[0]).toMatchObject({ value: '12', unit: 'weeks' })
  })
  it('says visits and streak, with classes in yoga', () => {
    expect(journeyFigures({ ...none, visits: 1, streak: 3 }).map((f) => `${f.value} ${f.label}`)).toEqual(['3 day streak', '1 gym visit'])
    expect(journeyFigures({ ...none, visits: 24, streak: 3, yoga: true }).map((f) => f.label)).toEqual(['class streak', 'yoga visits'])
  })
  it('shows a gain and a loss the same way', () => {
    expect(journeyFigures({ ...none, weights: [80, 75.5] })[0]).toMatchObject({ key: 'weight', value: '−4.5', unit: 'kg', label: 'weight change' })
    expect(journeyFigures({ ...none, weights: [60, 63] })[0]).toMatchObject({ key: 'weight', value: '+3', unit: 'kg', label: 'weight change' })
  })
})

describe('liftOf', () => {
  const g = (name: string, weight_kg: number | null, reps: number | null) => ({ exercise: { name }, best: { weight_kg, reps } })
  it('takes the heaviest, with its reps', () => {
    expect(liftOf([g('Squat', 80, 5), g('Deadlift', 100, 1), g('Push up', null, 30)])).toMatchObject({ value: '100', unit: 'kg', label: 'Deadlift, 1 rep' })
    expect(liftOf([g('Push up', null, 30), { exercise: { name: 'Row' }, best: null }])).toBeNull()
  })
})

describe('recordFigure', () => {
  it('splits a record into its number and unit', () => {
    expect(recordFigure('Bench press', '80 kg × 5')).toMatchObject({ key: 'lift', value: '80', unit: 'kg', label: 'Bench press, 5 reps' })
    expect(recordFigure('Push up', 'Bodyweight × 12')).toMatchObject({ value: '12', unit: 'reps', label: 'Push up' })
    expect(recordFigure('Plank', '1 min 05 s')).toMatchObject({ value: '1:05', unit: 'min', label: 'Plank' })
    expect(recordFigure('Plank', '45 s')).toMatchObject({ value: '45', unit: 's' })
    expect(recordFigure('Run', '2.5 km')).toMatchObject({ value: '2.5', unit: 'km' })
    expect(recordFigure('Dip', 'Bodyweight')).toBeNull()
  })
})
