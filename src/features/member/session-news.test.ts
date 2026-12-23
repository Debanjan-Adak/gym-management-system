import { expect, it } from 'vitest'
import { sessionNews } from './session-news'

const session = { id: 'a1', starts_at: '2026-12-24T01:30:00Z' }
const notice = (title: string, data: unknown, read_at: string | null = null) => ({ notification_type: 'appointment', title, data, read_at })

it('tags a moved or newly booked session until the notice is read', () => {
  expect(sessionNews([notice('Training session moved', { appointment_id: 'a1' })], session)?.label).toBe('Moved')
  expect(sessionNews([notice('2 training sessions booked', { days: ['2026-12-24', '2026-12-26'] })], session)?.label).toBe('New')
  expect(sessionNews([notice('Training session moved', { appointment_id: 'a1' }, '2026-12-22T10:00:00Z')], session)).toBeUndefined()
  expect(sessionNews([notice('Training session moved', { appointment_id: 'zz' })], session)).toBeUndefined()
})
