import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BillingSettings } from '@/features/staff/billing-api'
import { CapacityForm } from '../CapacityForm'
import { AutoBillsForm, BillDetailsForm, TaxForm } from './BillForms'
import { HoursForm } from './HoursForm'
import { saveOrAsk } from './submit'

// Each section hands SectionForm what it will send and ask: that is what is looked at here.
const got = vi.hoisted(() => ({ props: null as never as Record<string, any> }))
vi.mock('./hours', () => ({ useSaveOpeningHours: () => ({}) }))
vi.mock('./SectionForm', () => ({ SectionForm: (p: Record<string, unknown>) => { got.props = p; return null } }))
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
vi.mock('../api', () => ({ useSetCapacity: () => ({}) }))
vi.mock('@/features/staff/billing-api', () => ({ useSaveBillingSettings: () => ({}) }))

const settings: BillingSettings = {
  id: 1, business_name: 'Test Gym', billing_address: null, gstin: null, invoice_header: null, invoice_footer: null, invoice_prefix: 'INV',
  next_invoice_number: 44, tax_label: 'GST', tax_percent: 0, prices_include_tax: true,
  auto_renewal_invoices: false, renewal_invoice_days_before: 7, auto_pt_invoices: false, updated_at: '2027-01-01T00:00:00Z',
}
const state = { open: true, onDirty: () => {} }
/** Draws a section's form and gives back what it would send for an unchanged form. */
const drawn = (el: React.ReactElement) => { renderToStaticMarkup(el); return got.props }
const sent = (el: React.ReactElement) => { const p = drawn(el); return p.send(p.saved) }

describe('each section sends only its own columns', () => {
  it('capacity goes alone', () => {
    expect(sent(<CapacityForm {...state} settings={{ max_capacity: 30, timezone: 'Asia/Kolkata', currency_code: 'INR' }} />)).toBe(30)
  })
  it('bill details', () => {
    expect(Object.keys(sent(<BillDetailsForm {...state} settings={settings} />)).sort())
      .toEqual(['billing_address', 'business_name', 'gstin', 'invoice_footer', 'invoice_header', 'invoice_prefix'])
  })
  it('opening hours: only the two times', () => {
    expect(sent(<HoursForm {...state} hours={{ opens_at: '06:00', closes_at: '22:00' }} />)).toEqual({ opens_at: '06:00', closes_at: '22:00' })
  })
  it('opening hours: closing before or at opening is refused', () => {
    const { schema } = drawn(<HoursForm {...state} hours={{ opens_at: '06:00', closes_at: '22:00' }} />)
    for (const closes_at of ['05:00', '06:00']) {
      expect(schema.safeParse({ opens_at: '06:00', closes_at }).error.issues[0].message).toBe('Closing must be later than opening')
    }
  })
  it('tax', () => {
    expect(Object.keys(sent(<TaxForm {...state} settings={settings} />)).sort()).toEqual(['prices_include_tax', 'tax_label', 'tax_percent'])
  })
  it('automatic bills', () => {
    expect(Object.keys(sent(<AutoBillsForm {...state} settings={settings} />)).sort())
      .toEqual(['auto_pt_invoices', 'auto_renewal_invoices', 'renewal_invoice_days_before'])
  })
})

describe('automatic bills are not turned on without the question', () => {
  const save = vi.fn()
  const asked = vi.fn()
  beforeEach(() => { save.mockClear(); asked.mockClear() })
  const press = (saved: Partial<BillingSettings>, change: Partial<BillingSettings>) => {
    const p = drawn(<AutoBillsForm {...state} settings={{ ...settings, ...saved }} />)
    saveOrAsk({ ...p.saved, ...change }, p.ask, save, asked)
  }
  it('asks, and saves nothing yet, when either one goes on', () => {
    press({}, { auto_renewal_invoices: true })
    press({}, { auto_pt_invoices: true })
    press({ auto_renewal_invoices: true }, { auto_pt_invoices: true })
    expect(save).not.toHaveBeenCalled()
    expect(asked).toHaveBeenCalledTimes(3)
  })
  it('says who gets a bill', () => {
    press({}, { auto_renewal_invoices: true })
    expect(asked.mock.calls[0][0].body).toBe('From tonight, members whose plan ends within 7 days get a renewal bill and a notification.')
  })
  it('asks before billing renewals earlier', () => {
    press({ auto_renewal_invoices: true }, { renewal_invoice_days_before: 14 })
    expect(save).not.toHaveBeenCalled()
    expect(asked.mock.calls[0][0]).toMatchObject({ title: 'Bill earlier?', confirm: 'Save', body: 'From tonight, members whose plan ends within 14 days get a renewal bill and a notification.' })
  })
  it('saves at once when turning off, lowering the days or leaving them', () => {
    press({ auto_renewal_invoices: true }, { auto_renewal_invoices: false })
    press({ auto_renewal_invoices: true }, { renewal_invoice_days_before: 3 })
    press({ auto_renewal_invoices: true }, { renewal_invoice_days_before: 7 })
    press({}, { renewal_invoice_days_before: 14 })
    expect(asked).not.toHaveBeenCalled()
    expect(save).toHaveBeenCalledTimes(4)
  })
})
