import { expect, test } from 'vitest'
import { rangeOf } from './attendance-period'

const at = (q: string, today = '2026-12-28') => rangeOf(new URLSearchParams(q), today)
test('the week is the usual period, Monday to Sunday', () => {
  expect(at('')).toEqual({ kind: 'week', from: '2026-12-28', to: '2027-01-03' })
  expect(at('range=nonsense').kind).toBe('week')
})
test('days, months and leap years', () => {
  expect(at('range=today')).toMatchObject({ from: '2026-12-28', to: '2026-12-28' })
  expect(at('range=yesterday', '2026-03-01')).toMatchObject({ from: '2026-02-28', to: '2026-02-28' })
  expect(at('range=month')).toMatchObject({ from: '2026-12-01', to: '2026-12-31' })
  expect(at('range=month', '2028-02-10')).toMatchObject({ from: '2028-02-01', to: '2028-02-29' })
  expect(at('range=30d')).toMatchObject({ from: '2026-11-29', to: '2026-12-28' })
})
test('picked dates never run backwards', () => {
  expect(at('range=custom&from=2026-12-20&to=2026-12-10')).toMatchObject({ from: '2026-12-20', to: '2026-12-20' })
  expect(at('range=custom&from=x')).toMatchObject({ from: '2026-11-29', to: '2026-12-28' })
})
