import { useState } from 'react'
import { Link } from 'react-router'
import { ListCard, RowTag } from '@/components/shared/ListCard'
import { OpensHere } from '@/components/shared/OpensHere'
import { QueryList } from '@/components/shared/QueryState'
import { useAuth } from '@/features/auth/AuthProvider'
import { shortDate } from '@/lib/short'
import { useCreateAccount, useDecideRegistration, useLinkFingerprintNow, useRegistrations } from './api'
import { ACCOUNT, ApproveMember, btn, FINGER, REVIEW, useFingers, type Finger } from './registration-parts'

type Row = NonNullable<ReturnType<typeof useRegistrations>['data']>[number]


function RegistrationCard({ r, finger }: { r: Row; finger?: Finger }) {
  const decide = useDecideRegistration()
  const createAccount = useCreateAccount()
  const link = useLinkFingerprintNow()
  const [rejecting, setRejecting] = useState(false)
  const [approving, setApproving] = useState(false)
  const [reason, setReason] = useState('')
  const status = [
    finger && (FINGER[finger.status] ?? finger.status),
    r.status === 'APPROVED' && (ACCOUNT[r.provisioning_status] ?? r.provisioning_status),
    r.status === 'REJECTED' && r.rejection_reason,
  ].filter(Boolean).join(' · ')
  const error = decide.isError || createAccount.isError || link.isError

  return (
    <li className="cv-auto py-4">
      <div className="flex min-w-0 items-center gap-2">
        <Link to={r.id} className="min-w-0 truncate font-semibold leading-snug underline decoration-dashed decoration-1 underline-offset-4">{r.full_name}</Link>
        <RowTag tone={r.status === 'PENDING_REVIEW' ? 'warn' : r.status === 'APPROVED' ? 'good' : 'neutral'}>{REVIEW[r.status] ?? r.status}</RowTag>
        {finger?.fingerprint_id != null && <span className="ml-auto shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums">ID {finger.fingerprint_id}</span>}
      </div>
      <p className="mt-0.5 truncate text-xs text-[var(--text-faint)]">{r.email ?? 'No email'} · {shortDate(r.submitted_at)}</p>
      {status && <p className="mt-0.5 text-xs text-muted-foreground">{status}</p>}

      {approving && <ApproveMember r={r} onCancel={() => setApproving(false)} />}
      {r.status === 'PENDING_REVIEW' && !rejecting && !approving && (
        <div className="mt-3 flex gap-2">
          <button type="button" disabled={decide.isPending} onClick={() => (r.registration_type === 'MEMBER' ? setApproving(true) : decide.mutate({ id: r.id, decision: 'APPROVE' }))} className={`${btn} flex-1 bg-accent text-accent-foreground`}>
            Approve
          </button>
          <button type="button" onClick={() => setRejecting(true)} className={`${btn} flex-1 border`}>Reject</button>
        </div>
      )}

      {rejecting && (
        <OpensHere><div className="mt-3 flex flex-col gap-2">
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
        </div></OpensHere>
      )}

      {/* The account is created automatically when the reader saves the fingerprint (from the member's own form).
          Staff only step in when that automatic step failed. */}
      {r.status === 'APPROVED' && r.provisioning_status === 'FAILED' && (
        <button type="button" disabled={createAccount.isPending} onClick={() => createAccount.mutate(r.id)} className={`${btn} mt-3 w-full bg-accent text-accent-foreground`}>
          {createAccount.isPending ? 'Creating…' : 'Retry account'}
        </button>
      )}

      {r.status === 'APPROVED' && r.provisioning_status === 'COMPLETED' && finger?.old && finger.status === 'ENROLLED' && (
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
  const fingerFor = useFingers()
  // Trainer applications are the owner's to decide; the front desk sees member sign-ups only.
  const isOwner = useAuth().roles.includes('OWNER')

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Registrations</h1>
      <QueryList query={query} emptyTitle="No registration requests">
        {(all) => {
          const rows = isOwner ? all : all.filter((r) => r.registration_type === 'MEMBER')
          // Waiting requests first, in their own card with Approve on each; everything already decided below it.
          const waiting = rows.filter((r) => r.status === 'PENDING_REVIEW')
          const done = rows.filter((r) => r.status !== 'PENDING_REVIEW')
          const card = (r: (typeof rows)[number]) => <RegistrationCard key={r.id} r={r} finger={fingerFor(r)} />
          return (
            <div className="flex flex-col gap-4">
              <ListCard title={`To review · ${waiting.length}`} empty={waiting.length === 0 ? 'Nothing waiting' : undefined}>
                {waiting.map(card)}
              </ListCard>
              {done.length > 0 && <ListCard title="Done">{done.map(card)}</ListCard>}
            </div>
          )
        }}
      </QueryList>
    </>
  )
}
