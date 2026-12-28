import { describe, expect, it } from 'vitest'
import { toCsv } from './csv'

describe('toCsv', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(toCsv([['a,b', 'say "hi"', 'two\nlines'], [1, null, undefined]])).toBe('"a,b","say ""hi""","two\nlines"\r\n1,,')
  })
  it('stops a typed cell being read as a formula', () => {
    expect(toCsv([['=1+1', '+SUM(A1)', '-1+1', '@cmd']])).toBe("'=1+1,'+SUM(A1),'-1+1,'@cmd")
  })
  it('leaves negative money a number', () => {
    expect(toCsv([[-250, '-250.50']])).toBe('-250,-250.50')
  })
})
