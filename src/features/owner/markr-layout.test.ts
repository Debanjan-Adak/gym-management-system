import { describe, expect, it } from 'vitest'
import { layout, PAGE, underTitle, type Cell, type Table } from './markr-layout'

const table = (id: string, columns: string[], row: Cell[] = []): Table => ({ id, title: id, columns, rows: [row], total: 1 })
const lead = (t: Table) => { const l = layout(t); return [t.columns[l.title], t.columns[l.figure]] }

describe('layout', () => {
  it('leads each list with its own title and figure', () => {
    expect(lead(table('members', ['Name', 'Phone', 'Email', 'Plan', 'Status', 'Ends']))).toEqual(['Name', 'Status'])
    expect(lead(table('plans', ['Name', 'Type', 'Days', 'Price', 'Free yoga classes', 'Status']))).toEqual(['Name', 'Price'])
    expect(lead(table('person-appointments', ['Starts', 'Ends', 'Member', 'Trainer', 'Status']))).toEqual(['Starts', 'Status'])
    expect(lead(table('activity-log', ['When', 'Who', 'Action', 'Target']))).toEqual(['Action', undefined])
    expect(lead(table('staff-days', ['Date', 'Staff', 'State', 'Late minutes', 'Worked minutes', 'Note']))).toEqual(['Date', 'State'])
    expect(lead(table('staff-days', ['Staff', 'Working days', 'Late', 'Left early', 'Absent', 'Excused']))).toEqual(['Staff', undefined])
    expect(lead(table('money-monthly', ['Month', 'Collected', 'Refunds', 'Expenses', 'Net', 'Target']))).toEqual(['Month', 'Collected'])
  })
  it('falls back for a list it does not know', () => {
    expect(lead(table('new-one', ['Date', 'Thing']))).toEqual(['Date', undefined])
    expect(underTitle(table('new-one', ['Date', 'Thing']), ['1 Jan', 'x'])).toEqual(['Thing x'])
    expect(PAGE['new-one']).toBeUndefined()
  })
  it('writes every health note that was recorded, each on its own line', () => {
    const t = table('health', ['Member', 'Conditions', 'Medication', 'Injuries / pain', 'Restrictions', 'Allergies', 'Other', 'Surgery'])
    expect(underTitle(t, ['A', 'Asthma', '–', '–', '–', 'Nuts', '–', 'Knee'])).toEqual(['Asthma', 'Allergies Nuts', 'Surgery Knee'])
  })
  it('joins the chosen columns, zero included, and keeps the dues wording', () => {
    expect(underTitle(table('admissions', ['Month', 'Registrations', 'Approved', 'First memberships']), ['Jan', 3, 0, 1])).toEqual(['Registrations 3 · Approved 0 · First memberships 1'])
    expect(underTitle(table('dues', ['Member', 'Balance', 'Days overdue']), ['A', '₹5', 1])).toEqual(['1 day late'])
  })
})
