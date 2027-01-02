import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { computeTarget } from '@/features/nutrition/nutrition-api'

// The server works the protein target out in SQL. Both are held to one list of cases; this is the app's half.
const sql = readFileSync('supabase/tests/push_protein_cases.sql', 'utf8')
const cases = [...sql.matchAll(/\(([\d.]+), ([\d.]+), '\{([A-Z_,]*)\}'::text\[\], (\d+), (\d+)\)/g)]

describe('protein target cases shared with the database', () => {
  it('matches the app on every row', () => {
    expect(cases.length).toBeGreaterThanOrEqual(10)
    for (const [row, height, weight, goals, age, expected] of cases) {
      const t = computeTarget({ gender: null, age: +age, heightCm: +height, weightKg: +weight, activity: null, goals: goals.split(',').filter(Boolean) })
      expect(t.protein_g, row).toBe(+expected)
    }
  })
})
