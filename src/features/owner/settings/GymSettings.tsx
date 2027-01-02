import { useCallback, useState } from 'react'
import { ArrowsClockwise, Barbell, Clock, Percent, Receipt } from '@phosphor-icons/react'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { Unavailable } from '@/components/shared/Unavailable'
import { useBillingSettings, type BillingSettings } from '@/features/staff/billing-api'
import { useGymSettings } from '../api'
import { CapacityForm } from '../CapacityForm'
import { AutoBillsForm, BillDetailsForm, TaxForm } from './BillForms'
import { useOpeningHours } from './hours'
import { HoursForm } from './HoursForm'
import { LeaveConfirm, LeaveGuard } from './LeaveGuard'
import { Section } from './Section'

type Id = 'gym' | 'hours' | 'bill' | 'tax' | 'auto'

const autoSummary = (s: BillingSettings) => {
  const days = `${s.renewal_invoice_days_before} ${s.renewal_invoice_days_before === 1 ? 'day' : 'days'}`
  if (s.auto_renewal_invoices && s.auto_pt_invoices) return 'Renewals and PT'
  if (s.auto_renewal_invoices) return `Renewals, ${days} before`
  return s.auto_pt_invoices ? 'Monthly PT' : 'Off'
}

/** "06:00" as "6:00 am". */
const clock = (t: string) => {
  const h = Number(t.slice(0, 2))
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h < 12 ? 'am' : 'pm'}`
}

const loading = <SkeletonCard className="h-[4.5rem] rounded-[var(--radius-lg)]" />

/** Five sections, one open at a time. Each saves only its own settings. */
export function GymSettings() {
  const gym = useGymSettings()
  const billing = useBillingSettings()
  const hours = useOpeningHours()
  const [open, setOpen] = useState<Id | null>(null)
  const [dirty, setDirty] = useState(false)
  // A section waiting for the answer to "Leave without saving?"; `to: null` only shuts the open one.
  const [next, setNext] = useState<{ to: Id | null } | null>(null)
  const show = (to: Id | null) => { setDirty(false); setOpen(to) }
  const onDirty = useCallback((d: boolean) => setDirty(d), [])
  const section = (id: Id) => {
    const isOpen = open === id
    return { id: `set-${id}`, open: isOpen, onToggle: () => { const to = isOpen ? null : id; if (dirty) setNext({ to }); else show(to) } }
  }
  const form = (id: Id) => ({ open: open === id, onDirty })
  const b = billing.data

  return (
    <div className="flex flex-col gap-2 lg:max-w-4xl">
      {gym.isPending ? loading : gym.isLoadingError ? <Unavailable error={gym.error} onRetry={() => void gym.refetch()} /> : (
        <Section {...section('gym')} Icon={Barbell} title="Gym"
          summary={gym.data?.max_capacity == null ? 'Capacity not set' : `${gym.data.max_capacity} ${gym.data.max_capacity === 1 ? 'person' : 'people'}`}>
          <CapacityForm {...form('gym')} settings={gym.data} />
        </Section>
      )}
      {hours.isPending ? loading : hours.isLoadingError || !hours.data ? <Unavailable error={hours.error} onRetry={() => void hours.refetch()} /> : (
        <Section {...section('hours')} Icon={Clock} title="Opening hours" summary={`${clock(hours.data.opens_at)} to ${clock(hours.data.closes_at)}`}>
          <HoursForm {...form('hours')} hours={hours.data} />
        </Section>
      )}
      {billing.isPending ? loading : billing.isLoadingError || !b ? <Unavailable error={billing.error} onRetry={() => void billing.refetch()} /> : (
        <>
          <Section {...section('bill')} Icon={Receipt} title="Bill details" summary={b.gstin ? `GSTIN ${b.gstin}` : 'No GSTIN yet'}>
            <BillDetailsForm {...form('bill')} settings={b} />
          </Section>
          <Section {...section('tax')} Icon={Percent} title="Tax" summary={`${b.tax_label} ${Number(b.tax_percent)}%, ${b.prices_include_tax ? 'included in prices' : 'added to prices'}`}>
            <TaxForm {...form('tax')} settings={b} />
          </Section>
          <Section {...section('auto')} Icon={ArrowsClockwise} title="Automatic bills" summary={autoSummary(b)}>
            <AutoBillsForm {...form('auto')} settings={b} />
          </Section>
        </>
      )}
      <LeaveConfirm open={!!next} onStay={() => setNext(null)} onLeave={() => { if (next) show(next.to); setNext(null) }} />
      {dirty && <LeaveGuard />}
    </div>
  )
}
