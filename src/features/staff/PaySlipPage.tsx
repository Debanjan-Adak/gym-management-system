import { FilePdf } from '@phosphor-icons/react'
import { useState } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { CompactRow, ListCard, RowTag, StatStrip } from '@/components/shared/ListCard'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { useAuth } from '@/features/auth/AuthProvider'
import { clock, clockOf, dayProblems, MonthSwitch, STATE } from '@/features/owner/StaffPage'
import { monthLabel, monthOf, useMyPaySlip } from '@/features/owner/staff-api'
import { formatINR } from '@/lib/format'
import { makePdf } from '@/lib/pdf'
import { shareOrDownload } from '@/lib/share'
import { Spinner } from '@/components/ui/spinner'

const dayLabel = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })

/** A trainer's or receptionist's own pay for a month: the same figures the owner sees, day by day. */
export default function PaySlipPage() {
  const { session } = useAuth()
  const [month, setMonth] = useState(monthOf)
  const q = useMyPaySlip(month)
  const [pdf, setPdf] = useState<'idle' | 'busy' | 'error'>('idle')
  const slip = q.data?.slip
  const days = (q.data?.days ?? []).filter((d) => d.state !== 'OFF')
  const name = (session?.user.user_metadata?.full_name as string | undefined) ?? session?.user.email ?? ''

  // Four figures up top; the rest as a breakdown list (and both in the PDF).
  const tiles = slip ? [
    { label: 'Pay after cuts', value: formatINR(Number(slip.net_pay)) },
    { label: 'Monthly salary', value: formatINR(Number(slip.monthly_salary)) },
    { label: 'Days present', value: `${slip.days_present}/${slip.working_days}` },
    { label: 'Cut', value: formatINR(Number(slip.total_cut)) },
  ] : []
  const breakdown = slip ? [
    { label: 'Shift days this month', value: String(slip.working_days) },
    { label: 'Late', value: String(slip.late_days) },
    { label: 'Left early', value: String(slip.early_days) },
    { label: 'Short hours', value: String(slip.short_days) },
    { label: 'Absent', value: String(slip.absent_days) },
    { label: 'Paid leave', value: String(slip.excused_days) },
    { label: 'Cut for absence', value: formatINR(Number(slip.absent_cut)) },
    { label: 'Cut for late days', value: formatINR(Number(slip.bad_day_cut)) },
  ] : []
  const summary = [...tiles, ...breakdown]

  const download = async () => {
    setPdf('busy')
    try {
      const blob = await makePdf(`Pay slip · ${monthLabel(month)}`, name, [
        { kind: 'table', columns: ['Item', 'Value'], rows: summary.map((s) => [s.label, s.value]) },
        { kind: 'table', title: 'Days', columns: ['Day', 'State', 'In – out', 'Notes'], rows: days.map((d) => [
          dayLabel(d.work_date), (STATE[d.state] ?? STATE.OFF).label(d),
          d.first_in ? `${clock(d.first_in)} – ${d.last_out ? clock(d.last_out) : '…'}` : d.scheduled ? `Shift ${clockOf(d.shift_start)} – ${clockOf(d.shift_end)}` : '',
          dayProblems(d),
        ]) },
      ])
      await shareOrDownload(blob, `pay-slip-${month.slice(0, 7)}.pdf`, { title: 'Pay slip' })
      setPdf('idle')
    } catch {
      setPdf('error')
    }
  }

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Pay slip</h1>
      <div className="mb-4"><MonthSwitch month={month} onChange={setMonth} /></div>
      {q.isPending ? <ListSkeleton rows={4} />
        : q.isError ? (
          <div role="alert" className="rounded-[var(--radius-lg)] border p-5">
            <p className="font-semibold">Couldn't load your pay</p>
            <button onClick={() => q.refetch()} className="mt-3 rounded-full border px-5 text-sm">Try again</button>
          </div>
        ) : !slip ? (
          <div className="rounded-[var(--radius-lg)] border border-dashed p-6">
            <p className="font-semibold">Your pay isn't set up yet</p>
            <p className="mt-1 text-sm text-muted-foreground">The owner sets your salary and shifts. Your pay slip shows here after that.</p>
          </div>
        ) : (
          <>
            <StatStrip items={tiles} uniform />
            <button type="button" onClick={() => void download()} disabled={pdf === 'busy'} className={`${primaryBtn} mb-4 inline-flex w-full items-center justify-center gap-2 sm:w-auto`}>
              <FilePdf size={20} aria-hidden="true" />
              {pdf === 'busy' ? <><Spinner />Preparing…</> : 'Download PDF'}
            </button>
            {pdf === 'error' && <p role="alert" className="mb-4 text-sm text-[var(--danger)]">Couldn't make the PDF. Try again.</p>}
            <div className="mb-4">
              <ListCard title="Breakdown">
                {breakdown.map((b) => <CompactRow key={b.label} title={b.label} value={<span className="text-sm font-semibold tabular-nums">{b.value}</span>} />)}
              </ListCard>
            </div>
            <ListCard title="Days" empty={days.length === 0 ? 'No shift days counted this month' : undefined}>
              {[...days].reverse().map((d) => {
                const s = STATE[d.state] ?? STATE.OFF
                const problems = dayProblems(d)
                return (
                  <CompactRow
                    key={d.work_date}
                    title={dayLabel(d.work_date)}
                    tag={<RowTag tone={d.bad_day ? 'warn' : s.tone}>{s.label(d)}</RowTag>}
                    meta={(d.first_in
                      ? `${clock(d.first_in)} to ${d.last_out ? clock(d.last_out) : '…'}${problems ? ` · ${problems}` : ''}`
                      : `Shift ${clockOf(d.shift_start)} to ${clockOf(d.shift_end)}`) + (d.override_note ? ` · ${d.override_note}` : '')}
                  />
                )
              })}
            </ListCard>
          </>
        )}
    </>
  )
}
