import { z } from 'zod'
import { Field, TextAreaField } from '@/components/shared/Field'
import { Toggle } from '@/components/shared/FormParts'
import { useSaveBillingSettings, type BillingSettings, type BillingSettingsUpdate } from '@/features/staff/billing-api'
import { SectionForm, type SectionState } from './SectionForm'

type Props = SectionState & { settings: BillingSettings }

const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`)
const twoUp = 'grid gap-4 sm:grid-cols-2 sm:items-start'

const billSchema = z.object({
  business_name: text(120),
  billing_address: text(500),
  gstin: z.string().trim().toUpperCase().refine((v) => v === '' || /^[0-9A-Z]{15}$/.test(v), 'A GSTIN is 15 letters and numbers, with no spaces'),
  invoice_header: text(500),
  invoice_footer: text(500),
  invoice_prefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,10}$/, 'Use 1 to 10 letters or numbers'),
})

export function BillDetailsForm({ settings: s, ...state }: Props) {
  const mutation = useSaveBillingSettings()
  return (
    <SectionForm
      {...state}
      schema={billSchema}
      saved={{ business_name: s.business_name ?? '', billing_address: s.billing_address ?? '', gstin: s.gstin ?? '', invoice_header: s.invoice_header ?? '', invoice_footer: s.invoice_footer ?? '', invoice_prefix: s.invoice_prefix }}
      mutation={mutation}
      send={(v): BillingSettingsUpdate => ({
        business_name: v.business_name || null, billing_address: v.billing_address || null, gstin: v.gstin || null,
        invoice_header: v.invoice_header || null, invoice_footer: v.invoice_footer || null, invoice_prefix: v.invoice_prefix,
      })}
      saveLabel="Save bill details"
      done="Bill details saved"
    >
      {({ register, watch, formState: { errors: e } }) => (
        <>
          <div className={twoUp}>
            <Field label="Business name" maxLength={120} error={e.business_name?.message} {...register('business_name')} />
            <Field label="GSTIN (optional)" maxLength={15} autoCapitalize="characters" error={e.gstin?.message} {...register('gstin')} />
          </div>
          <TextAreaField label="Billing address" rows={3} maxLength={500} error={e.billing_address?.message} {...register('billing_address')} />
          <div className={twoUp}>
            <TextAreaField label="Top note (optional)" rows={3} maxLength={500} error={e.invoice_header?.message} {...register('invoice_header')} />
            <TextAreaField label="Bottom note (optional)" rows={3} maxLength={500} error={e.invoice_footer?.message} {...register('invoice_footer')} />
          </div>
          <div className={twoUp}>
            <Field label="Bill number starts with" maxLength={10} autoCapitalize="characters" error={e.invoice_prefix?.message} {...register('invoice_prefix')} />
            {/* On a PC it sits level with the box beside it, under that box's name. */}
            <p className="text-base sm:flex sm:min-h-12 sm:items-center sm:gap-2 sm:self-end">
              <span className="kit-note">Next bill </span>
              <span className="break-all font-bold tabular-nums">{`${watch('invoice_prefix').trim().toUpperCase() || s.invoice_prefix}-${String(s.next_invoice_number).padStart(5, '0')}`}</span>
            </p>
          </div>
        </>
      )}
    </SectionForm>
  )
}

const taxSchema = z.object({
  tax_label: z.string().trim().min(1, 'Add a tax name, such as GST').max(30, 'Keep it under 30 characters'),
  tax_percent: z.number({ message: 'Enter a number, such as 18' }).min(0, 'Tax cannot be less than 0').max(50, 'Tax can be 50% at most'),
  prices_include_tax: z.boolean(),
})

export function TaxForm({ settings: s, ...state }: Props) {
  const mutation = useSaveBillingSettings()
  return (
    <SectionForm
      {...state}
      schema={taxSchema}
      saved={{ tax_label: s.tax_label, tax_percent: Number(s.tax_percent), prices_include_tax: s.prices_include_tax }}
      mutation={mutation}
      send={(v): BillingSettingsUpdate => v}
      saveLabel="Save tax"
      done="Tax saved"
    >
      {({ register, watch, setValue, formState: { errors: e } }) => {
        const included = watch('prices_include_tax')
        return (
          <>
            <div className="grid grid-cols-2 items-start gap-4">
              <Field label="Tax name" maxLength={30} error={e.tax_label?.message} {...register('tax_label')} />
              <Field label="Tax (%)" type="number" inputMode="decimal" step="0.01" error={e.tax_percent?.message} {...register('tax_percent', { valueAsNumber: true })} />
            </div>
            <Toggle label="Prices include tax" note={included ? 'Tax is part of the price' : 'Tax is added to the price'}
              on={included} onChange={(on) => setValue('prices_include_tax', on, { shouldDirty: true })} />
            <p className="kit-note text-base">Bills already made keep their tax.</p>
          </>
        )
      }}
    </SectionForm>
  )
}

const autoSchema = z.object({
  auto_renewal_invoices: z.boolean(),
  renewal_invoice_days_before: z.number({ message: 'Enter how many days' }).int('Use whole days').min(1, 'At least 1 day').max(30, 'At most 30 days'),
  auto_pt_invoices: z.boolean(),
})

export function AutoBillsForm({ settings: s, ...state }: Props) {
  const mutation = useSaveBillingSettings()
  return (
    <SectionForm
      {...state}
      schema={autoSchema}
      saved={{ auto_renewal_invoices: s.auto_renewal_invoices, renewal_invoice_days_before: s.renewal_invoice_days_before, auto_pt_invoices: s.auto_pt_invoices }}
      mutation={mutation}
      send={(v): BillingSettingsUpdate => v}
      saveLabel="Save automatic bills"
      done="Automatic bills saved"
      // Turning one on, or billing renewals earlier, makes real bills and notifies members tonight, so it is asked.
      // What these say follows public.run_billing_jobs.
      ask={(v) => {
        const days = v.renewal_invoice_days_before
        const renewalOn = v.auto_renewal_invoices && !s.auto_renewal_invoices
        const ptOn = v.auto_pt_invoices && !s.auto_pt_invoices
        const earlier = v.auto_renewal_invoices && s.auto_renewal_invoices && days > s.renewal_invoice_days_before
        if (!renewalOn && !ptOn && !earlier) return null
        const body = [
          (renewalOn || earlier) && `members whose plan ends within ${days} ${days === 1 ? 'day' : 'days'} get a renewal bill and a notification`,
          ptOn && 'members with a monthly PT fee that is not billed yet get a bill and a notification, then every month',
        ].filter(Boolean).join(', and ')
        return renewalOn || ptOn
          ? { title: 'Turn on automatic bills?', body: `From tonight, ${body}.`, confirm: 'Turn on' }
          : { title: 'Bill earlier?', body: `From tonight, ${body}.`, confirm: 'Save' }
      }}
    >
      {({ register, watch, setValue, resetField, formState: { errors: e } }) => {
        const renewal = watch('auto_renewal_invoices')
        const pt = watch('auto_pt_invoices')
        return (
          <>
            <Toggle label="Renewal bills" note={renewal ? 'Made before a plan ends' : 'Off'} on={renewal}
              onChange={(on) => {
                setValue('auto_renewal_invoices', on, { shouldDirty: true })
                // The days box goes with the switch, so a wrong number in it must not go on blocking Save out of sight.
                if (!on) resetField('renewal_invoice_days_before')
              }} />
            {renewal && (
              <div className="sm:max-w-xs">
                <Field label="Days before a plan ends" type="number" inputMode="numeric" min={1} max={30} error={e.renewal_invoice_days_before?.message} {...register('renewal_invoice_days_before', { valueAsNumber: true })} />
              </div>
            )}
            <Toggle label="Monthly PT bills" note={pt ? 'One a month for each PT member' : 'Off'} on={pt}
              onChange={(on) => setValue('auto_pt_invoices', on, { shouldDirty: true })} />
          </>
        )
      }}
    </SectionForm>
  )
}
