import { SignIn } from '@phosphor-icons/react'
import { useState } from 'react'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatAgo, formatDateTime, formatDuration, formatTime } from '@/lib/format'
import { useMyAttendance } from './api'

type Tab = 'all' | 'month'

const monthKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7)

export default function AttendancePage() {
  const query = useMyAttendance()
  const [tab, setTab] = useState<Tab>('all')
  const [thisMonth] = useState(() => monthKey(new Date()))
  const all = query.data ?? []
  const monthCount = all.filter((s) => monthKey(new Date(s.check_in)) === thisMonth).length

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Attendance</h1>
      <QueryList query={query} emptyTitle="No visits recorded yet">
        {(rows) => {
          const shown = tab === 'month' ? rows.filter((s) => monthKey(new Date(s.check_in)) === thisMonth) : rows
          return (
            <ListCard
              title="Your visits"
              tabs={
                <FilterTabs
                  label="Filter visits"
                  value={tab}
                  onChange={setTab}
                  tabs={[{ id: 'all', label: 'All visits', count: rows.length }, { id: 'month', label: 'This month', count: monthCount }]}
                />
              }
              empty={shown.length === 0 ? 'No visits this month' : undefined}
            >
              {shown.map((s) => (
                <ListItem
                  key={s.id}
                  avatar={<Avatar><SignIn size={22} /></Avatar>}
                  who={formatDateTime(s.check_in)}
                  aside={
                    s.check_out ? (
                      <span className="font-dot text-2xl leading-none">{formatDuration(s.check_in, s.check_out)}</span>
                    ) : (
                      <span className="rounded-full bg-[var(--success)] px-3 py-1 font-dot text-sm text-black">Inside now</span>
                    )
                  }
                  date={`In ${formatTime(s.check_in)} · Out ${s.check_out ? formatTime(s.check_out) : 'not yet'}`}
                  ago={formatAgo(s.check_in)}
                  content={s.status === 'MANUALLY_CLOSED' ? 'Auto-closed after 12 hours' : undefined}
                />
              ))}
            </ListCard>
          )
        }}
      </QueryList>
    </>
  )
}
