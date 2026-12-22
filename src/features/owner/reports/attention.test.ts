import { describe, expect, it } from 'vitest'
import { attention } from './attention'

describe('attention', () => {
  it('lists what is waiting in a fixed order', () => {
    const { items } = attention({ complaints: 2, plans: 5, payments: 1, registrations: 3 })
    expect(items.map((i) => [i.key, i.count])).toEqual([['registrations', 3], ['payments', 1], ['plans', 5], ['complaints', 2]])
  })
  it('drops what has nothing waiting and words one item in the singular', () => {
    expect(attention({ registrations: 0, payments: 1, plans: 0, complaints: 0 }).items).toEqual([{ key: 'payments', count: 1, label: 'payment to verify' }])
  })
  it('is all clear only when every count is a known zero', () => {
    expect(attention({ registrations: 0, payments: 0, plans: 0, complaints: 0 })).toEqual({ items: [], unknown: [] })
    expect(attention({ registrations: 0, payments: undefined, plans: null, complaints: 0 }).unknown).toEqual(['payments', 'plans'])
  })
})
