import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
import { billTotals, lineMath } from './billing-api'

describe('lineMath', () => {
  it('multiplies, then takes a fixed or percent discount off', () => {
    expect(lineMath(500, 3)).toEqual({ gross: 1500, discount: 0, amount: 1500, valid: true })
    expect(lineMath(1500, 1, 'FIXED', 200)).toMatchObject({ discount: 200, amount: 1300, valid: true })
    expect(lineMath(999, 2, 'PERCENT', 10)).toMatchObject({ gross: 1998, discount: 199.8, amount: 1798.2, valid: true })
  })
  it('allows a free line but not a discount over the price, over 100% or below zero', () => {
    expect(lineMath(800, 1, 'PERCENT', 100)).toMatchObject({ amount: 0, valid: true })
    expect(lineMath(800, 1, 'FIXED', 801).valid).toBe(false)
    expect(lineMath(800, 1, 'PERCENT', 101).valid).toBe(false)
    expect(lineMath(800, 1, 'FIXED', -1).valid).toBe(false)
  })
})

describe('half a paisa rounds up, as the database does', () => {
  it('in a percent discount', () => {
    expect(lineMath(101, 1, 'PERCENT', 18.5)).toMatchObject({ discount: 18.69, amount: 82.31 })
  })
  it('in tax added on top', () => {
    expect(billTotals([lineMath(599, 1, 'PERCENT', 25)], 18, false)).toMatchObject({ tax: 80.87, total: 530.12 })
    expect(billTotals([lineMath(2999, 1, 'PERCENT', 50)], 5, false).total).toBe(1574.48)
  })
  it('for every whole price up to 3000 with common discounts and tax rates', () => {
    const wrong: string[] = []
    for (let price = 1; price <= 3000; price++) for (const off of [0, 5, 12.5, 25, 33]) for (const tax of [5, 12, 18]) {
      // The same sum in whole numbers: thousandths of a rupee for the discount, then hundredths of a paisa for the tax.
      const discount = Math.floor((price * off * 10 + 5) / 10)
      const net = price * 100 - discount
      const paise = net + Math.floor((net * tax + 50) / 100)
      if (billTotals([lineMath(price, 1, 'PERCENT', off)], tax, false).total !== paise / 100) wrong.push(`${price} -${off}% +${tax}%`)
    }
    expect(wrong).toEqual([])
  })
})

describe('billTotals', () => {
  const lines = [lineMath(1500, 1, 'FIXED', 100), lineMath(300, 2)]
  it('adds tax on top when prices exclude it', () => {
    expect(billTotals(lines, 18, false)).toEqual({ subtotal: 2100, discount: 100, tax: 360, taxable: 2000, total: 2360 })
  })
  it('takes tax out of the price when prices include it', () => {
    expect(billTotals(lines, 18, true)).toEqual({ subtotal: 2100, discount: 100, tax: 305.08, taxable: 1694.92, total: 2000 })
  })
  it('keeps paise sums clean', () => {
    expect(billTotals([{ gross: 0.1, discount: 0 }, { gross: 0.2, discount: 0 }], 0, true).total).toBe(0.3)
  })
})
