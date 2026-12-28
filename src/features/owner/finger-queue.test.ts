import { describe, expect, it } from 'vitest'
import { savedNeed, splitQueue } from './finger-queue'

const rows = [
  { status: 'CLAIMED', member_user_id: null as string | null },
  { status: 'QUEUED', member_user_id: 'u' },
  { status: 'ENROLLED', member_user_id: null },
  { status: 'LINKED', member_user_id: 'u' },
]

describe('fingerprint lists', () => {
  it('waiting is only a finger not saved; saved is apart; linked is in neither', () => {
    const { waiting, saved } = splitQueue(rows)
    expect(waiting.map((r) => r.status)).toEqual(['CLAIMED', 'QUEUED'])
    expect(saved.map((r) => r.status)).toEqual(['ENROLLED'])
  })
  it('names what is missing', () => {
    expect(savedNeed({ member_user_id: null })).toEqual({ word: 'Account', action: 'Make account' })
    expect(savedNeed({ member_user_id: 'u' })).toEqual({ word: 'Link' })
  })
})
