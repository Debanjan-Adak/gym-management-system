import { useState } from 'react'
import { Fingerprint } from '@phosphor-icons/react'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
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
  membership_expired: 'Membership expired, door stayed shut',
  membership_frozen: 'Membership frozen, door stayed shut',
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
            const name = p?.full_name ?? p?.email ?? 'Member'
            return (
              <ListItem
                key={s.id}
                avatar={<Avatar name={name} />}
                who={name}
                action={trainerIds.has(s.member_user_id) ? 'trainer, visited' : 'visited'}
                aside={
                  s.check_out ? (
                    <span className="font-dot text-2xl leading-none">{formatDuration(s.check_in, s.check_out)}</span>
                  ) : (
                    <span className="rounded-full bg-[var(--success)] px-3 py-1 font-dot text-sm text-black">Inside</span>
                  )
                }
                date={`In ${formatTime(s.check_in)} · Out ${s.check_out ? formatTime(s.check_out) : 'not yet'}`}
                ago={formatAgo(s.check_in)}
                content={s.status === 'MANUALLY_CLOSED' ? 'Auto-closed after 12 hours' : undefined}
              />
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
          {rows.map((e) => {
            const name = e.member_name ?? e.member_email ?? `Fingerprint ${e.device_member_identifier}`
            return (
              <ListItem
                key={e.id}
                avatar={e.member_name || e.member_email ? <Avatar name={name} /> : <Avatar><Fingerprint size={22} /></Avatar>}
                who={name}
                action={e.event_type === 'ENTRY' ? 'tapped in' : 'tapped out'}
                aside={
                  <span className={`rounded-full px-3 py-1 font-dot text-sm ${e.processing_status === 'REJECTED' ? 'bg-tile-sand text-tile-sand-fg' : 'bg-secondary'}`}>
                    {e.processing_status === 'PROCESSED' ? 'Recorded' : e.processing_status === 'REJECTED' ? 'Rejected' : 'Received'}
                  </span>
                }
                date={`${formatDateTime(e.device_timestamp)} · ${e.device_name} · ID ${e.device_member_identifier}`}
                ago={formatAgo(e.device_timestamp)}
                content={e.rejection_reason ? (REASON[e.rejection_reason] ?? e.rejection_reason) : undefined}
              />
            )
          })}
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
