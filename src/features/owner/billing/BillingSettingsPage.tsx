import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { CheckField, Field, primaryBtn, TextAreaField } from '@/components/shared/Field'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useBillingSettings, useSaveBillingSettings, type BillingSettings } from '@/features/staff/billing-api'

const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`)
const schema = z.object({
  business_name: text(120),
  billing_address: text(500),
  gstin: z.string().trim().toUpperCase().refine((v) => v === '' || /^[0-9A-Z]{15}$/.test(v), 'A GSTIN has 15 letters and numbers'),
  invoice_header: text(500),
  invoice_footer: text(500),
  invoice_prefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,10}$/, 'Use 1 to 10 letters or numbers'),
  tax_label: z.string().trim().min(1, 'Add a tax name').max(30, 'Keep it under 30 characters'),
  tax_percent: z.number({ message: 'Enter a number' }).min(0, 'Cannot be negative').max(50, 'At most 50%'),
  prices_include_tax: z.boolean(),
  auto_renewal_invoices: z.boolean(),
  renewal_invoice_days_before: z.number({ message: 'Enter days' }).int('Use whole days').min(1, 'At least 1 day').max(30, 'At most 30 days'),
  auto_pt_invoices: z.boolean(),
})
type Values = z.infer<typeof schema>

const card = 'flex flex-col gap-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5'

function SettingsForm({ initial, nextNumber }: { initial: Values; nextNumber: string }) {
  const save = useSaveBillingSettings()
  const { register, handleSubmit, formState, control } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial })
  const e = formState.errors
  const autoRenew = useWatch({ control, name: 'auto_renewal_invoices' })

  const onSubmit = (v: Values) =>
    save.mutate({
      business_name: v.business_name || null, billing_address: v.billing_address || null, gstin: v.gstin || null,
      invoice_header: v.invoice_header || null, invoice_footer: v.invoice_footer || null, invoice_prefix: v.invoice_prefix,
      tax_label: v.tax_label, tax_percent: v.tax_percent, prices_include_tax: v.prices_include_tax,
      auto_renewal_invoices: v.auto_renewal_invoices, renewal_invoice_days_before: v.renewal_invoice_days_before, auto_pt_invoices: v.auto_pt_invoices,
    })

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 lg:max-w-xl" noValidate>
      <section className={card}>
        <h2 className="text-lg font-extrabold leading-none">On the bill</h2>
        <Field label="Business name" maxLength={120} error={e.business_name?.message} {...register('business_name')} />
        <TextAreaField label="Billing address" maxLength={500} error={e.billing_address?.message} {...register('billing_address')} />
        <Field label="GSTIN (optional)" maxLength={15} autoCapitalize="characters" error={e.gstin?.message} {...register('gstin')} />
        <TextAreaField label="Top note (optional)" maxLength={500} error={e.invoice_header?.message} {...register('invoice_header')} />
        <TextAreaField label="Bottom note (optional), e.g. thank you or terms" maxLength={500} error={e.invoice_footer?.message} {...register('invoice_footer')} />
        <Field label="Bill number starts with" maxLength={10} autoCapitalize="characters" error={e.invoice_prefix?.message} {...register('invoice_prefix')} />
        <p className="-mt-2 text-sm text-muted-foreground">Next bill number: <span className="font-medium tabular-nums text-foreground">{nextNumber}</span></p>
      </section>

      <section className={card}>
        <h2 className="text-lg font-extrabold leading-none">Tax</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tax name" maxLength={30} error={e.tax_label?.message} {...register('tax_label')} />
          <Field label="Tax (%)" type="number" inputMode="decimal" step="0.01" error={e.tax_percent?.message} {...register('tax_percent', { valueAsNumber: true })} />
        </div>
        <CheckField label="Prices already include tax" {...register('prices_include_tax')} />
        <p className="-mt-2 text-sm text-muted-foreground">Changes apply to new bills only. Old bills keep the tax they were made with.</p>
      </section>

      <section className={card}>
        <h2 className="text-lg font-extrabold leading-none">Automatic bills</h2>
        <p className="text-sm text-muted-foreground">Off by default. Made once a day just after midnight. The member gets a notification and pays at the desk.</p>
        <CheckField label="Make a renewal bill before a membership ends" {...register('auto_renewal_invoices')} />
        {autoRenew && (
          <Field label="Days before the end" type="number" inputMode="numeric" error={e.renewal_invoice_days_before?.message} {...register('renewal_invoice_days_before', { valueAsNumber: true })} />
        )}
        <CheckField label="Make a monthly PT bill for each trainer with a monthly fee" {...register('auto_pt_invoices')} />
      </section>

      {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn&apos;t save. Try again.</p>}
      {save.isSuccess && !formState.isDirty && <p role="status" className="text-sm text-[var(--success)]">Saved.</p>}
      <button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? 'Saving…' : 'Save'}</button>
    </form>
  )
}

const toValues = (s: BillingSettings): Values => ({
  business_name: s.business_name ?? '', billing_address: s.billing_address ?? '', gstin: s.gstin ?? '',
  invoice_header: s.invoice_header ?? '', invoice_footer: s.invoice_footer ?? '', invoice_prefix: s.invoice_prefix,
  tax_label: s.tax_label, tax_percent: Number(s.tax_percent), prices_include_tax: s.prices_include_tax,
  auto_renewal_invoices: s.auto_renewal_invoices, renewal_invoice_days_before: s.renewal_invoice_days_before, auto_pt_invoices: s.auto_pt_invoices,
})

export default function BillingSettingsPage() {
  const settings = useBillingSettings()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Billing</h1>
      {settings.isPending ? (
        <SkeletonCard className="h-96 rounded-[var(--radius-lg)]" />
      ) : settings.isError || !settings.data ? (
        <p role="alert">Couldn&apos;t load billing settings. <button onClick={() => settings.refetch()} className="underline">Try again</button></p>
      ) : (
        <SettingsForm
          key={settings.data.updated_at}
          initial={toValues(settings.data)}
          nextNumber={`${settings.data.invoice_prefix}-${String(settings.data.next_invoice_number).padStart(5, '0')}`}
        />
      )}
    </>
  )
}
