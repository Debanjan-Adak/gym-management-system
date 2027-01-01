import { PageHead } from '@/components/kit/PageHead'
import { useState } from 'react'
import { CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { useAuth } from '@/features/auth/AuthProvider'
import { clock, clockOf, dayProblems, MonthSwitch, PaySlipCard, STATE } from '@/features/owner/StaffPage'
import { monthOf, useMyPaySlip } from '@/features/owner/staff-api'
import { btn } from '@/components/shared/styles'

const dayLabel = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })

/** A trainer's or receptionist's own pay for a month: the same figures the owner sees, day by day. */
export default function PaySlipPage() {
  const { session } = useAuth()
  const [month, setMonth] = useState(monthOf)
  const q = useMyPaySlip(month)
  const slip = q.data?.slip
  const days = (q.data?.days ?? []).filter((d) => d.state !== 'OFF')
  const name = (session?.user.user_metadata?.full_name as string | undefined) ?? session?.user.email ?? ''

  return (
    <div className="lg:max-w-3xl">
      <PageHead title="Pay slip" />
      <div className="mb-4 flex"><MonthSwitch month={month} onChange={setMonth} /></div>
      {q.isPending ? <ListSkeleton rows={4} />
        : q.isLoadingError ? (
          <div role="alert" className="rounded-[var(--radius-lg)] border p-4">
            <p className="font-semibold">Couldn't load your pay</p>
            <button onClick={() => q.refetch()} className={btn('secondary', 'sm', 'mt-3')}>Try again</button>
          </div>
        ) : !slip ? (
          <div className="rounded-[var(--radius-lg)] border border-dashed p-6">
            <p className="font-semibold">Your pay isn't set up yet</p>
            <p className="mt-1 text-base text-muted-foreground">The owner sets your salary and shifts. Your pay slip shows here after that.</p>
          </div>
        ) : (
          <>
            <PaySlipCard slip={slip} days={q.data?.days ?? []} month={month} name={name} />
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
    </div>
  )
}
