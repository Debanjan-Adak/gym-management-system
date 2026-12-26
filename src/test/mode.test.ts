import { describe, expect, it } from 'vitest'
import { modeFor, teaching } from '@/lib/mode'

describe('modeFor', () => {
  it('keeps a yoga plan in yoga mode whatever was chosen', () => {
    expect(modeFor('YOGA', 'gym')).toEqual({ yoga: true, canSwitch: false })
  })
  it('follows the choice on gym + yoga', () => {
    expect(modeFor('GYM_YOGA', 'gym')).toEqual({ yoga: false, canSwitch: true })
    expect(modeFor('GYM_YOGA', 'yoga')).toEqual({ yoga: true, canSwitch: true })
  })
  it('never puts a gym plan or no plan in yoga mode', () => {
    expect(modeFor('GYM', 'yoga')).toEqual({ yoga: false, canSwitch: false })
    expect(modeFor(undefined, 'yoga')).toEqual({ yoga: false, canSwitch: false })
  })
})

describe('teaching', () => {
  it('reads yoga in any case', () => {
    expect(teaching(['Yoga', 'Power YOGA'])).toEqual({ teachesYoga: true, onlyYoga: true })
  })
  it('tells a mixed trainer from a yoga one', () => {
    expect(teaching(['yoga', 'Strength'])).toEqual({ teachesYoga: true, onlyYoga: false })
  })
  it('is neither without yoga or without specialities', () => {
    expect(teaching(['Strength'])).toEqual({ teachesYoga: false, onlyYoga: false })
    expect(teaching([])).toEqual({ teachesYoga: false, onlyYoga: false })
  })
})
