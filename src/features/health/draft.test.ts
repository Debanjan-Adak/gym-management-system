import { describe, expect, it } from 'vitest'
import { emptyValues, signupQuestions, storable } from './health-questions'

describe('what a half-filled sign-up keeps in the browser', () => {
  const all = (['about', 'medical', 'lifestyle', 'goals', 'body'] as const).flatMap((s) => signupQuestions(s))
  const filled = Object.fromEntries(Object.keys(emptyValues(all)).map((k) => [k, 'yes']))
  const kept = Object.keys(storable(filled))
  it('keeps the plain details', () => {
    expect(kept).toContain('emergency_name')
    expect(kept).toContain('joining_date')
  })
  it('keeps no medical, habit, goal or body answer', () => {
    const health = new Set((['medical', 'lifestyle', 'goals', 'body'] as const).flatMap((s) => signupQuestions(s).map((q) => q.key)))
    expect(health.size).toBeGreaterThan(10)
    expect(kept.filter((k) => health.has(k.replace(/__yn$/, '')))).toEqual([])
  })
})
