import { describe, expect, it, vi } from 'vitest'
import { streaks } from '@/features/member/ActivityCalendar'
import { hoursTrained, journeyFigures, liftsOf, recordFigure, togglePick, usualPicks, withRecord, type Visit } from './figures'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))

const none = { today: '2026-12-28', since: null, visits: [], streak: 0, best: 0, yoga: false, lifts: [], weights: [] }
const get = (x: Partial<Parameters<typeof journeyFigures>[0]>) => journeyFigures({ ...none, ...x })
const said = (x: Partial<Parameters<typeof journeyFigures>[0]>) => get(x).map((f) => [f.value, f.unit, f.label].filter(Boolean).join(' '))
const visit = (day: string, from: string, to: string | null, status = 'COMPLETED'): Visit => ({ check_in: `${day}T${from}:00+05:30`, check_out: to && `${day}T${to}:00+05:30`, status })

describe('journeyFigures', () => {
  it('leaves out everything missing or zero', () => {
    expect(get({})).toEqual([])
    expect(get({ since: '2026-12-28', weights: [70] })).toEqual([])
    expect(get({ weights: [70, 72, 70] })).toEqual([])
  })
  it('counts days for the first two weeks, then whole weeks', () => {
    expect(said({ since: '2026-12-27' })).toEqual(['1 day since joining'])
    expect(said({ since: '2026-12-15' })).toEqual(['13 days since joining'])
    expect(said({ since: '2026-10-01' })).toEqual(['12 weeks since joining'])
  })
  it('says streaks, visits, this month and hours', () => {
    const visits = [visit('2026-12-28', '06:00', '07:30'), visit('2026-12-01', '06:00', '07:00'), visit('2026-11-30', '06:00', '07:00')]
    expect(said({ visits, streak: 3, best: 9 })).toEqual(['3 day streak', '9 best streak', '3 visits', '2 visits this month', '3 hours trained'])
    expect(said({ visits: [visit('2026-12-28', '06:00', '07:00')], streak: 1, yoga: true })).toEqual(['1 class streak', '1 visit', '1 visit this month', '1 hour trained'])
  })
  it('counts no time for a visit staff closed, or one still open', () => {
    const visits = [visit('2026-12-28', '06:00', null, 'ACTIVE'), visit('2026-12-27', '06:00', '18:00', 'MANUALLY_CLOSED')]
    expect(hoursTrained(visits)).toBe(0)
    expect(get({ visits }).map((f) => f.id)).toEqual(['visits', 'month'])
    expect(hoursTrained([...visits, visit('2026-12-26', '06:00', '08:15')])).toBe(2)
  })
  it('shows a gain and a loss the same way', () => {
    expect(said({ weights: [80, 75.5] })).toEqual(['−4.5 kg weight change'])
    expect(said({ weights: [60, 63] })).toEqual(['+3 kg weight change'])
  })
  it('takes weekday streaks as the app counts them: weekends neither add nor break', () => {
    const weekend = (d: string) => [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())
    const { current, max } = streaks(new Set(['2026-12-17', '2026-12-18', '2026-12-21']), '2026-12-21', weekend)
    expect(said({ streak: current, best: max })).toEqual(['3 day streak', '3 best streak'])
  })
})

describe('lifts', () => {
  const g = (id: string, name: string, weight_kg: number | null) => ({ exercise: { id, name }, best: { weight_kg } })
  it('takes the three heaviest, one per exercise, and nothing without weight', () => {
    expect(liftsOf([g('a', 'Squat', 80), g('b', 'Deadlift', 100), g('c', 'Bench', 40), g('d', 'Row', 50), g('e', 'Push up', null)]).map((f) => f.label)).toEqual(['Deadlift', 'Squat', 'Row'])
    expect(liftsOf([g('e', 'Push up', null), { exercise: { id: 'x', name: 'Plank' }, best: null }])).toEqual([])
  })
  it('splits a record into its number and unit', () => {
    expect(recordFigure('Bench press', '80 kg × 5')).toMatchObject({ id: 'lift:record', value: '80', unit: 'kg', label: 'Bench press' })
    expect(recordFigure('Push up', 'Bodyweight × 12')).toMatchObject({ value: '12', unit: 'reps' })
    expect(recordFigure('Plank', '1 min 05 s')).toMatchObject({ value: '1:05', unit: 'min' })
    expect(recordFigure('Plank', '45 s')).toMatchObject({ value: '45', unit: 's' })
    expect(recordFigure('Dip', 'Bodyweight')).toBeNull()
  })
  it('puts a new record in place of the older best', () => {
    const list = withRecord(liftsOf([g('a', 'Squat', 80), g('b', 'Deadlift', 100)]), recordFigure('Squat', '90 kg × 1')!)
    expect(list.map((f) => `${f.value} ${f.label}`)).toEqual(['90 Squat', '100 Deadlift'])
  })
})

describe('picks', () => {
  const all = get({ since: '2026-10-01', streak: 4, best: 9, visits: [visit('2026-12-28', '06:00', '08:00')], lifts: liftsOf([{ exercise: { id: 'b', name: 'Deadlift' }, best: { weight_kg: 100 } }]), weights: [80, 75] })
  it('starts with three good ones and never the weight', () => {
    expect(usualPicks(all)).toEqual(['streak', 'visits', 'lift:b'])
    expect(usualPicks(all, 'best')).toEqual(['best', 'streak', 'visits'])
    expect(usualPicks(all.filter((f) => f.id === 'weight'))).toEqual([])
    expect(usualPicks(withRecord(all, recordFigure('Squat', '90 kg')!))[0]).toBe('lift:record')
  })
  it('keeps the order picked and stops at the limit', () => {
    expect(togglePick(['a'], 'b', 3)).toEqual(['a', 'b'])
    expect(togglePick(['a', 'b', 'c'], 'd', 3)).toEqual(['a', 'b', 'c'])
    expect(togglePick(['a', 'b', 'c'], 'a', 3)).toEqual(['b', 'c'])
  })
})
