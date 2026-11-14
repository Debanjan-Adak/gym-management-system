import { QueryList } from '@/components/shared/QueryState'
import { formatDateTime, formatDuration, formatTime } from '@/lib/format'
import { useMyAttendance } from './api'

export default function AttendancePage() {
  const query = useMyAttendance()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Attendance</h1>
      <QueryList query={query} emptyTitle="No visits recorded yet" emptyHint="Your check-in and check-out times appear here after you use the entry scanner.">
        {(rows) => (
          <ul className="flex flex-col gap-[var(--tile-gap)]">
            {rows.map((s) => (
              <li key={s.id} className="cv-auto rounded-[var(--radius-lg)] border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-semibold">{formatDateTime(s.check_in)}</p>
                  {s.check_out ? (
                    <span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs">{formatDuration(s.check_in, s.check_out)}</span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-[var(--success)] px-3 py-1 text-xs font-semibold text-black">Inside now</span>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  In {formatTime(s.check_in)} · Out {s.check_out ? formatTime(s.check_out) : '—'}
                </p>
                {s.status === 'MANUALLY_CLOSED' && <p className="mt-1 text-xs">You did not tap out, so this visit was closed after 12 hours.</p>}
              </li>
            ))}
          </ul>
        )}
      </QueryList>
    </>
  )
}
