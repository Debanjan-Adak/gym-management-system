import { useState } from 'react'
import { ListCard, ListRow, RowHead } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatAgo, formatDateTime, formatDuration, formatTime } from '@/lib/format'
import { useOccupancy, useTrainersPresent } from '../member/api'
import { useDirectory, useEventLog, useSessions, useStaff } from './api'
import { DevicesPanel } from './DevicesPanel'
import { ForecastPanel } from './ForecastPanel'

const REASON: Record<string, string> = {
  unknown_member_identifier: 'Fingerprint not linked to a member',
  already_inside: 'Already checked in',
  no_active_session: 'Exit with no check-in',
  exit_before_entry: 'Exit time before check-in',
  too_soon: 'Second tap within 10 seconds, ignored',
  not_an_active_member_or_trainer: 'Person is not an active member or trainer',
}

type Tab = 'expected' | 'sessions' | 'log' | 'devices'
const TABS: { id: Tab; label: string }[] = [
  { id: 'expected', label: 'Expected today' },
  { id: 'sessions', label: 'Visits' },
  { id: 'log', label: 'Fingerprint log' },
  { id: 'devices', label: 'Devices' },
]

function Sessions() {
  const query = useSessions()
  const directory = useDirectory()
  const staff = useStaff()
  const trainerIds = new Set((staff.data ?? []).filter((r) => r.role === 'TRAINER' && r.status === 'ACTIVE').map((r) => r.user_id))
  return (
    <QueryList query={query} emptyTitle="No visits recorded yet">
      {(rows) => (
        <ListCard>
          {rows.map((s) => {
            const p = directory.data?.get(s.member_user_id)
            return (
              <ListRow key={s.id}>
                <RowHead
                  title={
                    <>
                      {p?.full_name ?? p?.email ?? 'Member'}
                      {trainerIds.has(s.member_user_id) && <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 font-dot text-sm">Trainer</span>}
                    </>
                  }
                  aside={
                    s.check_out ? (
                      <span className="font-dot text-2xl leading-none">{formatDuration(s.check_in, s.check_out)}</span>
                    ) : (
                      <span className="rounded-full bg-[var(--success)] px-3 py-1 font-dot text-sm text-black">Inside</span>
                    )
                  }
                  sub={
                    <span className="flex items-center justify-between gap-3">
                      <span>In {formatTime(s.check_in)} · Out {s.check_out ? formatTime(s.check_out) : 'not yet'}</span>
                      <span>{formatAgo(s.check_in)}</span>
                    </span>
                  }
                />
                {s.status === 'MANUALLY_CLOSED' && <p className="mt-2 rounded-lg bg-secondary p-3 text-sm">Auto-closed after 12 hours</p>}
              </ListRow>
            )
          })}
        </ListCard>
      )}
    </QueryList>
  )
}

function EventLog() {
  const query = useEventLog()
  return (
    <QueryList query={query} emptyTitle="No fingerprint events yet">
      {(rows) => (
        <ListCard>
          {rows.map((e) => (
            <ListRow key={e.id}>
              <RowHead
                title={`${e.event_type === 'ENTRY' ? 'IN' : 'OUT'} · ${e.member_name ?? e.member_email ?? `Fingerprint ${e.device_member_identifier}`}`}
                aside={
                  <span className={`rounded-full px-3 py-1 font-dot text-sm ${e.processing_status === 'REJECTED' ? 'bg-tile-sand text-tile-sand-fg' : 'bg-secondary'}`}>
                    {e.processing_status === 'PROCESSED' ? 'Recorded' : e.processing_status === 'REJECTED' ? 'Rejected' : 'Received'}
                  </span>
                }
                sub={`${formatDateTime(e.device_timestamp)} · ${e.device_name} · ID ${e.device_member_identifier}`}
              />
              {e.rejection_reason && <p className="mt-2 rounded-lg bg-secondary p-3 text-sm">{REASON[e.rejection_reason] ?? e.rejection_reason}</p>}
            </ListRow>
          ))}
        </ListCard>
      )}
    </QueryList>
  )
}

export default function OwnerAttendancePage() {
  const [tab, setTab] = useState<Tab>('expected')
  const occupancy = useOccupancy()
  const trainers = useTrainersPresent()

  return (
    <>
      <h1 className="text-4xl font-black">Attendance</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Inside now: <span className="font-heading text-2xl font-black text-foreground" aria-live="polite">{occupancy.data?.current_occupancy ?? 'n/a'}</span>
        <span className="ml-3">Trainers here: <span className="font-semibold text-foreground">{trainers.data ?? 'n/a'}</span></span>
      </p>

      <div role="tablist" aria-label="Attendance views" className="mt-4 flex gap-2 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 rounded-full border px-5 text-sm ${tab === t.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {tab === 'expected' && <ForecastPanel />}
        {tab === 'sessions' && <Sessions />}
        {tab === 'log' && <EventLog />}
        {tab === 'devices' && <DevicesPanel />}
      </div>
    </>
  )
}
