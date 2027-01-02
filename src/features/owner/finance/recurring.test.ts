import { beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteExpense, saveExpense, type ExpenseInput, type SaveError } from '../finance-api'
import { nextMonthly, saveProblem, saveSteps } from './recurring'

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

const was = { category: 'Rent', amount: 100, date: '2027-01-02', note: '', method: 'CASH' as const }
const dearer = { ...was, amount: 120 }
const moved = { ...was, date: '2027-01-01' }

/** The database calls a Save of the edit window ends in. */
async function calls(over: Partial<Parameters<typeof saveSteps>[0]>) {
  const next = over.next ?? was
  const steps = saveSteps({ opened: was, next, repeats: false, on: false, coming: false, ...over })
  rpc.mockClear()
  await saveExpense({ id: 'e1', seriesId: 's1', v: next as ExpenseInput, steps })
  return rpc.mock.calls.map((c) => c[0] as string)
}

describe('what Save calls', () => {
  beforeEach(() => rpc.mockReset().mockResolvedValue({ error: null }))
  it('nothing when nothing changed', async () => {
    expect(await calls({})).toEqual([])
    expect(await calls({ repeats: true, on: true })).toEqual([])
  })
  it('the expense alone for an edit that does not repeat', async () => {
    expect(await calls({ next: dearer })).toEqual(['update_expense'])
  })
  it('starts and stops repeating', async () => {
    expect(await calls({ on: true })).toEqual(['repeat_expense'])
    expect(await calls({ on: true, next: dearer })).toEqual(['update_expense', 'repeat_expense'])
    expect(await calls({ repeats: true })).toEqual(['stop_recurring_expense'])
    expect(await calls({ repeats: true, next: dearer })).toEqual(['update_expense', 'stop_recurring_expense'])
  })
  it('changes this month only unless the coming months are picked', async () => {
    expect(await calls({ repeats: true, on: true, next: dearer })).toEqual(['update_expense'])
    expect(await calls({ repeats: true, on: true, next: dearer, coming: true })).toEqual(['update_expense', 'repeat_expense'])
  })
  it('keeps a changed date to this month', async () => {
    expect(await calls({ repeats: true, on: true, next: moved, coming: true })).toEqual(['update_expense'])
  })
  it('leaves repeating alone when it could not be loaded', async () => {
    expect(await calls({ repeats: undefined, on: false, next: dearer })).toEqual(['update_expense'])
  })
  it('does not save the expense again on a second press', async () => {
    expect(await calls({ on: true, next: dearer, saved: dearer })).toEqual(['repeat_expense'])
    expect(await calls({ repeats: true, on: true, coming: true, next: dearer, saved: dearer })).toEqual(['repeat_expense'])
  })
  it('says which part was saved when the second call fails', async () => {
    rpc.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: 'x' } })
    const err = await saveExpense({ id: 'e1', v: dearer, steps: ['expense', 'start'] }).catch((e: SaveError) => e)
    expect(err).toMatchObject({ step: 'start', expenseSaved: true })
    expect(saveProblem('start', true)).toBe('The expense was saved. Repeating was not turned on.')
    expect(saveProblem('expense', false)).toBe('Nothing was saved.')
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
