import { expect, test } from 'vitest'
import { refusedNow } from './door'

const tap = (id: string, time: string, reason: string | null = null) => ({ device_member_identifier: id, device_timestamp: `2026-12-23T${time}:00Z`, processing_status: reason ? 'REJECTED' : 'PROCESSED', rejection_reason: reason })

test('someone turned away twice is one row, the latest first', () => {
  const rows = refusedNow([tap('1', '08:00', 'membership_expired'), tap('1', '08:05', 'membership_expired'), tap('2', '08:10', 'membership_frozen')])
  expect(rows.map((r) => [r.device_member_identifier, r.device_timestamp.slice(11, 16)])).toEqual([['2', '08:10'], ['1', '08:05']])
})

test('someone let in afterwards drops off', () => {
  expect(refusedNow([tap('1', '08:00', 'membership_expired'), tap('1', '08:20')])).toEqual([])
})

test('a double tap neither shows nor hides a real refusal', () => {
  expect(refusedNow([tap('1', '08:00', 'too_soon')])).toEqual([])
  expect(refusedNow([tap('1', '08:00', 'membership_expired'), tap('1', '08:01', 'too_soon')])).toHaveLength(1)
})

test('one person with two fingers is one row, and drops off when the other finger is let in', () => {
  const by = (id: string, time: string, reason: string | null = null) => ({ ...tap(id, time, reason), member_email: 'a@example.test' })
  expect(refusedNow([by('7', '08:00', 'membership_expired'), by('8', '08:05', 'membership_expired')])).toHaveLength(1)
  expect(refusedNow([by('7', '08:00', 'membership_expired'), by('8', '08:20')])).toEqual([])
})
