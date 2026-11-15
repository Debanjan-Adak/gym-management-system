import { useState } from 'react'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { QueryList } from '@/components/shared/QueryState'
import { formatAgo, formatDateTime, formatDuration, formatTime } from '@/lib/format'
import { useMyAttendance } from './api'

type Tab = 'all' | 'month'

const monthKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7)

export default function AttendancePage() {
  const query = useMyAttendance()
  const [tab, setTab] = useState<Tab>('all')
  const all = query.data ?? []
  const [thisMonth] = useState(() => monthKey(new Date()))
  const monthCount = all.filter((s) => monthKey(new Date(s.check_in)) === thisMonth).length

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Attendance</h1>
      {all.length > 0 && (
        <div className="mb-4">
          <FilterTabs
            label="Filter visits"
            value={tab}
            onChange={setTab}
            tabs={[{ id: 'all', label: 'All visits', count: all.length }, { id: 'month', label: 'This month', count: monthCount }]}
          />
        </div>
      )}
      <QueryList query={query} emptyTitle="No visits recorded yet">
        {(rows) => {
          const shown = tab === 'month' ? rows.filter((s) => monthKey(new Date(s.check_in)) === thisMonth) : rows
          return (
            <div className="rounded-[var(--radius-lg)] border bg-card px-4 lg:px-6">
              {shown.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No visits this month</p>}
              <ul className="divide-y divide-dashed divide-border">
                {shown.map((s) => (
                  <li key={s.id} className="cv-auto py-4">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-semibold">{formatDateTime(s.check_in)}</p>
                      {s.check_out ? (
                        <span className="shrink-0 font-dot text-2xl leading-none">{formatDuration(s.check_in, s.check_out)}</span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-[var(--success)] px-3 py-1 font-dot text-sm text-black">Inside now</span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-3 text-xs text-[var(--text-faint)]">
                      <span>In {formatTime(s.check_in)} · Out {s.check_out ? formatTime(s.check_out) : 'not yet'}</span>
                      <span>{formatAgo(s.check_in)}</span>
                    </div>
                    {s.status === 'MANUALLY_CLOSED' && <p className="mt-2 rounded-lg bg-secondary p-3 text-sm">Auto-closed after 12 hours</p>}
                  </li>
                ))}
              </ul>
            </div>
          )
        }}
      </QueryList>
    </>
  )
}
