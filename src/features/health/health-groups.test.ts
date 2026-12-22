import { expect, it } from 'vitest'
import { GROUPS, SECTIONS } from './health-questions'

it('puts every question of a section in exactly one group', () => {
  for (const s of SECTIONS) {
    const keys = GROUPS.filter((g) => g.section === s.id).flatMap((g) => g.keys)
    expect([...keys].sort()).toEqual(s.questions.map((q) => q.key).sort())
  }
})
