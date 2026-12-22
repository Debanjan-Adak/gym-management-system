import { expect, it } from 'vitest'
import { shortMoney } from './geometry'

it('shortens long money and leaves the rest alone', () => {
  expect(shortMoney('₹9,999')).toEqual({ figure: '₹9,999' })
  expect(shortMoney('₹45,565')).toEqual({ figure: '₹45.6', unit: 'K' })
  expect(shortMoney('₹99,960')).toEqual({ figure: '₹1', unit: 'L' })
  expect(shortMoney('₹11,84,700')).toEqual({ figure: '₹11.8', unit: 'L' })
  expect(shortMoney('₹1,69,700')).toEqual({ figure: '₹1.7', unit: 'L' })
  expect(shortMoney('-₹97,100')).toEqual({ figure: '-₹97.1', unit: 'K' })
  expect(shortMoney('₹1,20,00,000')).toEqual({ figure: '₹1.2', unit: 'Cr' })
  expect(shortMoney('214')).toEqual({ figure: '214' })
})
