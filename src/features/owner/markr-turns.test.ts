import { describe, expect, it } from 'vitest'
import { choicesOf, readSaved, requestBody, tablesOf, type Turn } from './markr-turns'

const turn = (p: Partial<Turn>): Turn => ({ id: 1, q: 'q', answer: 'secret answer', tables: [], state: 'done', ...p })

describe('requestBody', () => {
  it('sends the last four answered questions, cut to 300 characters, and no answers or records', () => {
    const turns = [
      turn({ q: 'one' }), turn({ q: 'two' }), turn({ q: 'a guide', local: true }), turn({ q: 'three' }),
      turn({ q: 'Is sahil here (Sahil Khan)', sent: 'Is sahil here', pick: 'u1' }), turn({ q: 'x'.repeat(400) }),
      turn({ q: 'broke', state: 'failed' }),
    ]
    const body = requestBody('next', turns)
    expect(body.earlier).toEqual(['two', 'three', 'Is sahil here', 'x'.repeat(300)])
    expect(JSON.stringify(body)).not.toContain('secret answer')
  })
  it('refers to the last answer only when it finished', () => {
    expect(requestBody('n', [turn({ answerId: 't:dues' })]).last).toBe('t:dues')
    expect(requestBody('n', [turn({ answerId: 't:dues', state: 'failed' })]).last).toBeUndefined()
  })
  it('carries the pick, and leaves it out otherwise', () => {
    expect(JSON.parse(JSON.stringify(requestBody('his dues', [], 'u1')))).toEqual({ question: 'his dues', period: '30d', earlier: [], pick: 'u1' })
    expect('pick' in JSON.parse(JSON.stringify(requestBody('his dues', [])))).toBe(false)
  })
})

describe('saved and received data', () => {
  it('reads turns saved before choices existed', () => {
    const old = [{ id: 1, q: 'Unpaid dues', answer: 'a', tables: [{ id: 'dues', title: 'Dues', columns: ['Member'], rows: [['A']], total: 1 }], state: 'done' }]
    const [t] = readSaved(JSON.stringify(old))
    expect([t.q, t.tables.length, t.choices, t.sent, t.state]).toEqual(['Unpaid dues', 1, undefined, undefined, 'done'])
  })
  it('drops what cannot be drawn', () => {
    expect(readSaved('not json')).toEqual([])
    expect(readSaved('{"a":1}')).toEqual([])
    const bad = readSaved(JSON.stringify([null, 5, { id: 'x' }, { id: 2, q: 'q', answer: 'a', tables: [null, { id: 'm', title: 'm', total: 0 }], choices: [{ id: 3 }], page: 7, state: 'reading' }]))
    expect(bad).toHaveLength(1)
    expect([bad[0].tables, bad[0].choices, bad[0].page, bad[0].state]).toEqual([[], undefined, undefined, 'failed'])
  })
  it('keeps only whole choices and tables with columns', () => {
    expect(choicesOf([{ id: 'u1', label: 'Sahil' }, { id: '', label: 'x' }, null])).toEqual([{ id: 'u1', label: 'Sahil' }])
    expect(choicesOf('no')).toBeUndefined()
    expect(tablesOf([{ id: 'x', title: 'Nothing', columns: [], rows: [], total: 0 }])).toEqual([])
  })
})
