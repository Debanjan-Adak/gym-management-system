import { describe, expect, it } from 'vitest'
import { searchMembers, searchRank, type Searchable } from './member-search'

const asha: Searchable = { name: 'Asha Rao', phone: '+919876512345', ids: [12] }
const ravi: Searchable = { name: 'Ravi Kumar', phone: '+919812000012', ids: [120, 7] }
const meera: Searchable = { name: 'Meera Iyer', phone: null }
const all = [ravi, asha, meera]
const names = (q: string) => searchMembers(q, all, (m) => m).map((m) => m.name)

describe('member search', () => {
  it('a short number matches the ID only, exact first', () => {
    expect(names('12')).toEqual(['Asha Rao', 'Ravi Kumar'])
    expect(searchRank('12345', asha)).toBeNull() // in the phone, not an ID
  })
  it('matches any of a person’s IDs from its start, never its middle', () => {
    expect(names('7')).toEqual(['Ravi Kumar'])
    expect(names('20')).toEqual([])
  })
  it('a longer number matches the phone, spaces and +91 allowed', () => {
    expect(names('987651')).toEqual(['Asha Rao'])
    expect(names('+91 98765 12345')).toEqual(['Asha Rao'])
  })
  it('words match the name, every word, any order', () => {
    expect(names('rao ash')).toEqual(['Asha Rao'])
    expect(names('monthly')).toEqual([])
  })
  it('an empty query keeps everyone in the given order', () => {
    expect(names('  ')).toEqual(['Ravi Kumar', 'Asha Rao', 'Meera Iyer'])
  })
})
