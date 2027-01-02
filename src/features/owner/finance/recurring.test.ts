import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addExpense, deleteExpense, saveExpense, type ExpenseInput, type SaveError } from '../finance-api'
import { nextDay, nextMonthly, nextWeekly, saveProblem, saveSteps } from './recurring'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/client', () => ({ supabase: { rpc } }))

describe('next monthly date', () => {
  it('gives a short month its last day, and goes back to the 31st after it', () => {
    expect(nextMonthly('2027-01-31', '2027-01-31')).toBe('2027-02-28')
    expect(nextMonthly('2027-01-31', '2027-02-28')).toBe('2027-03-31')
    expect(nextMonthly('2027-01-31', '2027-04-01')).toBe('2027-04-30')
  })
  it('knows a leap year', () => {
    expect(nextMonthly('2028-01-31', '2028-01-31')).toBe('2028-02-29')
  })
  it('adds nothing for the months behind a past date', () => {
    expect(nextMonthly('2026-03-02', '2027-01-15')).toBe('2027-02-02')
    expect(nextMonthly('2026-03-20', '2027-01-15')).toBe('2027-01-20')
  })
  it('is a month away when the expense, or its monthly day, is today', () => {
    expect(nextMonthly('2027-01-02', '2027-01-02')).toBe('2027-02-02')
    expect(nextMonthly('2026-12-02', '2027-01-02')).toBe('2027-02-02')
    expect(nextMonthly('2026-12-31', '2026-12-31')).toBe('2027-01-31')
  })
})

describe('next weekly date', () => {
  it('is a week after today, on the same weekday', () => {
    expect(nextWeekly('2027-01-02', '2027-01-02')).toBe('2027-01-09')
    expect(nextWeekly('2026-12-28', '2027-01-02')).toBe('2027-01-04')
    expect(nextWeekly('2026-12-26', '2027-01-02')).toBe('2027-01-09')
  })
  it('crosses a month end', () => {
    expect(nextWeekly('2027-01-29', '2027-01-29')).toBe('2027-02-05')
  })
  it('names the weekday', () => {
    expect(nextDay('2027-01-09', 'WEEK')).toBe('Sat, 9 Jan')
    expect(nextDay('2027-02-02', 'MONTH')).toBe('2 Feb')
  })
})

const was = { category: 'Rent', amount: 100, date: '2027-01-02', note: '', method: 'CASH' as const }
const dearer = { ...was, amount: 120 }
const moved = { ...was, date: '2027-01-01' }

/** The database calls a Save of the edit window ends in. */
async function calls(over: Partial<Parameters<typeof saveSteps>[0]>) {
  const next = over.next ?? was
  const every = over.every ?? over.repeats ?? 'MONTH'
  const steps = saveSteps({ opened: was, next, repeats: null, on: false, coming: false, ...over, every })
  rpc.mockClear()
  await saveExpense({ id: 'e1', seriesId: 's1', v: next as ExpenseInput, every, steps })
  return rpc.mock.calls.map((c) => c[0] as string)
}

describe('what Save calls', () => {
  beforeEach(() => rpc.mockReset().mockResolvedValue({ error: null }))
  it('nothing when nothing changed', async () => {
    expect(await calls({})).toEqual([])
    expect(await calls({ repeats: 'MONTH', on: true })).toEqual([])
  })
  it('the expense alone for an edit that does not repeat', async () => {
    expect(await calls({ next: dearer })).toEqual(['update_expense'])
  })
  it('starts and stops repeating', async () => {
    expect(await calls({ on: true })).toEqual(['repeat_expense'])
    expect(await calls({ on: true, next: dearer })).toEqual(['update_expense', 'repeat_expense'])
    expect(await calls({ repeats: 'MONTH' })).toEqual(['stop_recurring_expense'])
    expect(await calls({ repeats: 'MONTH', next: dearer })).toEqual(['update_expense', 'stop_recurring_expense'])
  })
  it('changes this month only unless the coming months are picked', async () => {
    expect(await calls({ repeats: 'MONTH', on: true, next: dearer })).toEqual(['update_expense'])
    expect(await calls({ repeats: 'MONTH', on: true, next: dearer, coming: true })).toEqual(['update_expense', 'repeat_expense'])
  })
  it('keeps a changed date to this month', async () => {
    expect(await calls({ repeats: 'MONTH', on: true, next: moved, coming: true })).toEqual(['update_expense'])
  })
  it('sends how often when starting, and leaves it out when only the details move on', async () => {
    await calls({ on: true, every: 'WEEK' })
    expect(rpc.mock.calls[0]).toEqual(['repeat_expense', { p_expense_id: 'e1', p_every: 'WEEK' }])
    await calls({ repeats: 'WEEK', on: true, next: dearer, coming: true })
    expect(rpc.mock.calls[1]).toEqual(['repeat_expense', { p_expense_id: 'e1', p_every: undefined }])
  })
  it('calls once for a changed frequency, whatever was picked about the coming ones', async () => {
    for (const coming of [false, true]) {
      expect(await calls({ repeats: 'MONTH', on: true, every: 'WEEK', coming })).toEqual(['repeat_expense'])
      expect(await calls({ repeats: 'MONTH', on: true, every: 'WEEK', next: dearer, coming })).toEqual(['update_expense', 'repeat_expense'])
      expect(rpc.mock.calls[1][1]).toEqual({ p_expense_id: 'e1', p_every: 'WEEK' })
    }
    expect(await calls({ repeats: 'MONTH', on: true, every: 'WEEK', next: dearer, saved: dearer })).toEqual(['repeat_expense'])
    expect(await calls({ repeats: 'MONTH', on: false, every: 'WEEK' })).toEqual(['stop_recurring_expense'])
  })
  it('leaves repeating alone when it could not be loaded', async () => {
    expect(await calls({ repeats: undefined, on: false, next: dearer })).toEqual(['update_expense'])
  })
  it('does not save the expense again on a second press', async () => {
    expect(await calls({ on: true, next: dearer, saved: dearer })).toEqual(['repeat_expense'])
    expect(await calls({ repeats: 'MONTH', on: true, coming: true, next: dearer, saved: dearer })).toEqual(['repeat_expense'])
  })
  it('says which part was saved when the second call fails', async () => {
    rpc.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: 'x' } })
    const err = await saveExpense({ id: 'e1', v: dearer, every: 'MONTH', steps: ['expense', 'start'] }).catch((e: SaveError) => e)
    expect(err).toMatchObject({ step: 'start', expenseSaved: true })
    expect(saveProblem('start', true)).toBe('The expense was saved. Repeating was not turned on.')
    expect(saveProblem('every', false)).toBe('Repeating was not changed.')
    expect(saveProblem('expense', false)).toBe('Nothing was saved.')
  })
})

describe('adding', () => {
  const plain: ExpenseInput = { category: 'Rent', amount: 100, date: '2027-01-02', note: '' }
  beforeEach(() => rpc.mockReset().mockResolvedValue({ error: null }))
  it('calls add_expense alone unless repeating was turned on', async () => {
    await addExpense(plain)
    await addExpense({ ...plain, repeats: undefined })
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(['add_expense', 'add_expense'])
    expect(rpc.mock.calls[0][1]).not.toHaveProperty('p_every')
  })
  it('makes the expense and its series in one call', async () => {
    await addExpense({ ...plain, repeats: 'WEEK' })
    expect(rpc.mock.calls).toEqual([['add_recurring_expense', expect.objectContaining({ p_every: 'WEEK' })]])
  })
})

describe('deleting', () => {
  beforeEach(() => rpc.mockReset().mockResolvedValue({ error: null }))
  it('stops the series first when asked, and deletes nothing if that fails', async () => {
    await deleteExpense({ id: 'e1', stopId: 's1' })
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(['stop_recurring_expense', 'delete_expense'])
    rpc.mockReset().mockResolvedValue({ error: { message: 'x' } })
    await expect(deleteExpense({ id: 'e1', stopId: 's1' })).rejects.toMatchObject({ stopped: false })
    expect(rpc).toHaveBeenCalledTimes(1)
  })
  it('leaves the series alone otherwise', async () => {
    await deleteExpense({ id: 'e1' })
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(['delete_expense'])
  })
})
