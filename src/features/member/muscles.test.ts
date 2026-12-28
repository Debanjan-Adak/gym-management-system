import { expect, test } from 'vitest'
import { muscleLists } from './muscles'

const g = (name: string, muscle_group: string | null) => ({ exercise: { name, muscle_group } })
const names = (list: ReturnType<typeof g>[]) => muscleLists(list).map((m) => [m.name, m.list.map((x) => x.exercise.name)])

test('one list for each muscle in use, in body order, exercises by name', () => {
  expect(names([g('Run', 'Cardio'), g('Curl', 'Arms'), g('Fly', 'Chest'), g('Bench', 'Chest')]))
    .toEqual([['Chest', ['Bench', 'Fly']], ['Arms', ['Curl']], ['Cardio', ['Run']]])
})

test('no group, or a group not known, goes under Other', () => {
  expect(names([g('A', null), g('B', 'Neck')])).toEqual([['Other', ['A', 'B']]])
  expect(names([])).toEqual([])
})
