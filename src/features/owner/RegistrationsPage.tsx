import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { X } from '@phosphor-icons/react'
import { Avatar, CompactRow, IconAction, ListCard, RowTag, rowActionBtn, rowActionPrimary } from '@/components/shared/ListCard'
import { OpensHere } from '@/components/shared/OpensHere'
import { QueryList } from '@/components/shared/QueryState'
import { useAuth } from '@/features/auth/AuthProvider'
import { shortDate } from '@/lib/short'
import { useCreateAccount, useDecideRegistration, useLinkFingerprintNow, useRegistrations } from './api'
import { ACCOUNT, FINGER, REVIEW, useFingers, type Finger } from './registration-parts'
import { buttonRow } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'
import { btn as btnCls } from '@/components/shared/styles'

type Row = NonNullable<ReturnType<typeof useRegistrations>['data']>[number]


function RegistrationCard({ r, finger }: { r: Row; finger?: Finger }) {
  const decide = useDecideRegistration()
  const createAccount = useCreateAccount()
  const link = useLinkFingerprintNow()
  const base = useLocation().pathname.startsWith('/reception') ? '/reception' : '/owner'
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const status = [
    finger && (FINGER[finger.status] ?? finger.status),
    r.status === 'APPROVED' && (ACCOUNT[r.provisioning_status] ?? r.provisioning_status),
    r.status === 'REJECTED' && r.rejection_reason,
  ].filter(Boolean).join(' · ')
  const error = decide.isError || createAccount.isError || link.isError
  const open = rejecting

  // The row's one step sits at its right end (CompactRow `action`); a step that needs a form opens below the row.
  const waitingActions = r.status === 'PENDING_REVIEW' && !open ? (
    <div className="flex items-center gap-2">
      {/* One way to approve, from here or from Invitations: the one-screen page (details, plan, fingerprint, account, welcome card). */}
      <Link to={`${base}/registrations/${r.id}`} aria-label={`Approve ${r.full_name}`} className={`${rowActionPrimary} flex-1 justify-center`}>
        Approve
      </Link>
      <IconAction label={`Reject ${r.full_name}`} onClick={() => setRejecting(true)}><X size={20} weight="bold" /></IconAction>
    </div>
  ) : undefined
  const action = r.status === 'APPROVED' && r.provisioning_status === 'FAILED' ? (
    // The account is created automatically when the reader saves the fingerprint (from the member's own form).
    // Staff only step in when that automatic step failed.
    <button type="button" disabled={createAccount.isPending} onClick={() => createAccount.mutate(r.id)} className={rowActionPrimary}>
      {createAccount.isPending ? <><Spinner />Creating…</> : 'Retry account'}
    </button>
  ) : r.status === 'APPROVED' && r.provisioning_status === 'COMPLETED' && finger?.old && finger.status === 'ENROLLED' ? (
    <button type="button" disabled={link.isPending} onClick={() => link.mutate(r.invitation_id)} className={rowActionBtn}>
      {link.isPending ? <><Spinner />Linking…</> : 'Link fingerprint'}
    </button>
  ) : undefined

  const below = (waitingActions || rejecting || error) && (
    <>
      {waitingActions}
      {rejecting && (
        <OpensHere><div className="flex flex-col gap-2">
          <label htmlFor={`why-${r.id}`} className="text-sm text-muted-foreground">Reason (the applicant is not told)</label>
          <input
            id={`why-${r.id}`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={200}
            className="h-12 rounded-full border border-[var(--border-strong)] bg-background px-4 text-base"
          />
          <div className={buttonRow}>
            <button
              type="button"
              disabled={decide.isPending || reason.trim().length < 3}
              onClick={() => decide.mutate({ id: r.id, decision: 'REJECT', reason: reason.trim() }, { onSuccess: () => setRejecting(false) })}
              className={btnCls('dangerSolid', 'lg', 'lg:w-fit')}
            >
              Reject
            </button>
            <button type="button" onClick={() => setRejecting(false)} className={btnCls('secondary', 'lg', 'lg:w-fit')}>Cancel</button>
          </div>
        </div></OpensHere>
      )}
      {error && <p role="alert" className="text-sm text-[var(--danger)]">That didn't work. Try again.</p>}
    </>
  )

  return (
    <CompactRow
      to={r.id}
      avatar={<Avatar name={r.full_name} />}
      title={r.full_name}
      // Waiting rows sit under 'To review' already, so only decided rows carry a state tag.
      tag={r.status === 'PENDING_REVIEW' ? undefined : <RowTag tone={r.status === 'APPROVED' ? 'good' : 'neutral'}>{REVIEW[r.status] ?? r.status}</RowTag>}
      value={<span className="whitespace-nowrap text-base font-semibold tabular-nums">{finger?.fingerprint_id != null ? `ID ${finger.fingerprint_id}` : shortDate(r.submitted_at)}</span>}
      meta={status || r.email}
      action={action}
      below={below || undefined}
    />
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
              <ListCard title={`To review (${waiting.length})`} empty={waiting.length === 0 ? 'Nothing waiting' : undefined}>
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
