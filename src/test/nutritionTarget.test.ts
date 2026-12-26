import { describe, expect, it } from 'vitest'
import { computeTarget } from '@/features/nutrition/nutrition-api'

type In = Parameters<typeof computeTarget>[0]
const man: In = { gender: 'MALE', age: 29, heightCm: 177, weightKg: 65, activity: 'SEDENTARY', goals: ['GENERAL'] }
const woman: In = { ...man, gender: 'FEMALE', heightCm: 162, weightKg: 55 }
const lose = ['FAT_LOSS']

describe('computeTarget', () => {
  it('lands within 3% of the ICMR-NIN 2020 sedentary figures', () => {
    expect(Math.abs(computeTarget(man).kcal / 2110 - 1)).toBeLessThan(0.03)
    expect(Math.abs(computeTarget(woman).kcal / 1660 - 1)).toBeLessThan(0.03)
  })

  it('gives no deficit to the underweight or under 18', () => {
    for (const v of [{ ...man, weightKg: 52, goals: lose }, { ...man, age: 17, goals: lose }]) {
      const t = computeTarget(v)
      expect(t.goal).toBe('hold')
      expect(t.kcal).toBe(t.tdee)
    }
  })

  it('counts protein on a reference weight above BMI 25', () => {
    expect(computeTarget({ ...man, heightCm: 170, weightKg: 120, goals: lose }).protein_g).toBeLessThan(180)
  })

  it('floors a man on lose at 1500', () => {
    expect(computeTarget({ ...man, age: 60, heightCm: 160, weightKg: 55, goals: lose }).kcal).toBe(1500)
  })

  it('never puts a small woman on lose above her tdee', () => {
    const t = computeTarget({ ...woman, age: 70, heightCm: 145, weightKg: 40, goals: lose })
    expect(t.goal).toBe('lose')
    expect(t.tdee).toBeLessThan(1200)
    expect(t.kcal).toBe(t.tdee)
  })

  it('has macros that add up to the calories', () => {
    const cases: In[] = [man, woman, { ...man, weightKg: 120, heightCm: 170, goals: lose }, { ...woman, activity: 'ACTIVE', goals: ['MUSCLE_GAIN'] }, { ...woman, age: 70, heightCm: 145, weightKg: 40, goals: lose }]
    for (const v of cases) {
      const t = computeTarget(v)
      expect(t.carbs_g).toBeGreaterThanOrEqual(0)
      expect(Math.abs(t.protein_g * 4 + t.carbs_g * 4 + t.fat_g * 9 - t.kcal)).toBeLessThanOrEqual(15)
    }
  })
})
