import { useState } from 'react'
import { QueryList } from '@/components/shared/QueryState'
import { formatDateTime, formatDuration, formatTime } from '@/lib/format'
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
    <QueryList query={query} emptyTitle="No visits recorded yet" emptyHint="Visits appear here as soon as the entry device sends a check-in.">
      {(rows) => (
        <ul className="flex flex-col gap-[var(--tile-gap)]">
          {rows.map((s) => {
            const p = directory.data?.get(s.member_user_id)
            return (
              <li key={s.id} className="cv-auto rounded-[var(--radius-lg)] border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 truncate font-semibold">
                    {p?.full_name ?? p?.email ?? 'Member'}
                    {trainerIds.has(s.member_user_id) && <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-xs font-normal">Trainer</span>}
                  </p>
                  {s.check_out ? (
                    <span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs">{formatDuration(s.check_in, s.check_out)}</span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-[var(--success)] px-3 py-1 text-xs font-semibold text-black">Inside</span>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatDateTime(s.check_in)} · In {formatTime(s.check_in)} · Out {s.check_out ? formatTime(s.check_out) : '—'}
                </p>
                {s.status === 'MANUALLY_CLOSED' && <p className="mt-1 text-xs">Did not tap out: closed automatically after 12 hours.</p>}
              </li>
            )
          })}
        </ul>
      )}
    </QueryList>
  )
}

function EventLog() {
  const query = useEventLog()
  return (
    <QueryList query={query} emptyTitle="No fingerprint events yet" emptyHint="Every scan the device sends is logged here, including ones that were rejected.">
      {(rows) => (
        <ul className="flex flex-col gap-[var(--tile-gap)]">
          {rows.map((e) => (
            <li key={e.id} className="cv-auto rounded-[var(--radius-lg)] border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 truncate font-semibold">
                  {e.event_type === 'ENTRY' ? 'IN' : 'OUT'} · {e.member_name ?? e.member_email ?? `Fingerprint ${e.device_member_identifier}`}
                </p>
                <span className={`shrink-0 rounded-full px-3 py-1 text-xs ${e.processing_status === 'REJECTED' ? 'bg-tile-sand text-tile-sand-fg' : 'bg-secondary'}`}>
                  {e.processing_status === 'PROCESSED' ? 'Recorded' : e.processing_status === 'REJECTED' ? 'Rejected' : 'Received'}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {formatDateTime(e.device_timestamp)} {formatTime(e.device_timestamp)} · {e.device_name} · ID {e.device_member_identifier}
              </p>
              {e.rejection_reason && <p className="mt-1 text-xs">{REASON[e.rejection_reason] ?? e.rejection_reason}</p>}
            </li>
          ))}
        </ul>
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
        Inside now: <span className="font-heading text-2xl font-black text-foreground" aria-live="polite">{occupancy.data?.current_occupancy ?? '—'}</span>
        <span className="ml-3">Trainers here: <span className="font-semibold text-foreground">{trainers.data ?? '—'}</span></span>
        <span className="ml-3 text-xs">Updates every few seconds</span>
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
