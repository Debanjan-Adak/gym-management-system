import { Fingerprint } from '@phosphor-icons/react'
import { useState } from 'react'
import { QueryList } from '@/components/shared/QueryState'
import { formatDate } from '@/lib/format'
import {
  useCreateAccount, useDecideRegistration, useLinkFingerprintNow, useRegistrations, useReservations,
} from './api'

const REVIEW: Record<string, string> = { PENDING_REVIEW: 'To review', APPROVED: 'Approved', REJECTED: 'Rejected' }
const ACCOUNT: Record<string, string> = { NOT_STARTED: 'No account yet', IN_PROGRESS: 'Creating account', COMPLETED: 'Account created', FAILED: 'Account failed' }
const FINGER: Record<string, string> = { RESERVED: 'Waiting for finger', ENROLLED: 'Finger enrolled', LINKED: 'Linked' }
const chip = 'rounded-full bg-secondary px-3 py-1 font-dot text-sm'
const btn = 'h-12 rounded-full px-5 text-sm font-semibold disabled:opacity-50'

type Row = NonNullable<ReturnType<typeof useRegistrations>['data']>[number]

function RegistrationCard({ r, finger }: { r: Row; finger?: { fingerprint_id: number; status: string } }) {
  const decide = useDecideRegistration()
  const createAccount = useCreateAccount()
  const link = useLinkFingerprintNow()
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const error = decide.isError || createAccount.isError || link.isError

  return (
    <li className="rounded-[var(--radius-lg)] border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{r.full_name}</p>
          <p className="truncate text-xs text-muted-foreground">{r.email ?? 'No email'} · {formatDate(r.submitted_at)}</p>
        </div>
        <span className={`${chip} shrink-0`}>{REVIEW[r.status] ?? r.status}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {finger && (
          <span className={`${chip} inline-flex items-center gap-1`}>
            <Fingerprint size={14} aria-hidden="true" />
            ID {finger.fingerprint_id} · {FINGER[finger.status] ?? finger.status}
          </span>
        )}
        {r.status === 'APPROVED' && <span className={chip}>{ACCOUNT[r.provisioning_status] ?? r.provisioning_status}</span>}
        {r.status === 'REJECTED' && r.rejection_reason && <span className={chip}>{r.rejection_reason}</span>}
      </div>

      {r.status === 'PENDING_REVIEW' && !rejecting && (
        <div className="mt-3 flex gap-2">
          <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, decision: 'APPROVE' })} className={`${btn} flex-1 bg-accent text-accent-foreground`}>
            Approve
          </button>
          <button type="button" onClick={() => setRejecting(true)} className={`${btn} flex-1 border`}>Reject</button>
        </div>
      )}

      {rejecting && (
        <div className="mt-3 flex flex-col gap-2">
          <label htmlFor={`why-${r.id}`} className="text-sm text-muted-foreground">Reason (the applicant is not told)</label>
          <input
            id={`why-${r.id}`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={200}
            className="h-12 rounded-md border border-[var(--border-strong)] bg-background px-3 text-base"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={decide.isPending || reason.trim().length < 3}
              onClick={() => decide.mutate({ id: r.id, decision: 'REJECT', reason: reason.trim() }, { onSuccess: () => setRejecting(false) })}
              className={`${btn} flex-1 bg-[var(--danger)] text-black`}
            >
              Reject
            </button>
            <button type="button" onClick={() => setRejecting(false)} className={`${btn} flex-1 border`}>Cancel</button>
          </div>
        </div>
      )}

      {r.status === 'APPROVED' && (r.provisioning_status === 'NOT_STARTED' || r.provisioning_status === 'FAILED') && (
        <button type="button" disabled={createAccount.isPending} onClick={() => createAccount.mutate(r.id)} className={`${btn} mt-3 w-full bg-accent text-accent-foreground`}>
          {createAccount.isPending ? 'Creating…' : r.provisioning_status === 'FAILED' ? 'Retry account' : 'Create account'}
        </button>
      )}

      {r.status === 'APPROVED' && r.provisioning_status === 'COMPLETED' && finger?.status === 'ENROLLED' && (
        <button type="button" disabled={link.isPending} onClick={() => link.mutate(r.invitation_id)} className={`${btn} mt-3 w-full border`}>
          {link.isPending ? 'Linking…' : 'Link fingerprint now'}
        </button>
      )}

      {error && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">That didn't work. Try again.</p>}
    </li>
  )
}

export default function RegistrationsPage() {
  const query = useRegistrations()
  const reservations = useReservations()
  const byInvitation = new Map((reservations.data ?? []).map((x) => [x.invitation_id, x]))

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Registrations</h1>
      <QueryList query={query} emptyTitle="No registration requests">
        {(rows) => (
          <ul className="flex flex-col gap-[var(--tile-gap)] pc-list">
            {rows.map((r) => (
              <RegistrationCard key={r.id} r={r} finger={byInvitation.get(r.invitation_id)} />
            ))}
          </ul>
        )}
      </QueryList>
    </>
  )
}
