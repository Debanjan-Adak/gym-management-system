import { Amount } from '@/components/shared/ListCard'
import { useState } from 'react'
import { OpensHere } from '@/components/shared/OpensHere'
import { PlanKindIcon } from '@/components/shared/PlanKindIcon'
import { formatINR } from '@/lib/format'
import { actionError } from '@/features/staff/staff-api'
import { useAllPlans, useDecideRegistration, useRecordSignupPayment, useRegistrationFingerprints, useReservations } from './api'
import { buttonRow } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'
import { btn as btnCls } from '@/components/shared/styles'

// Pieces shared by the registrations list and the one-screen approval page.

export type Finger = { fingerprint_id: number | null; status: string; old?: boolean }

/** Fingerprint number and state per registration: the waiting line first, the old reservation table for older sign-ups. */
export function useFingers() {
  const reservations = useReservations()
  const fingers = useRegistrationFingerprints()
  const byRequest = new Map((fingers.data ?? []).map((x): [string, Finger] => [x.registration_request_id, { fingerprint_id: x.fingerprint_id, status: x.state }]))
  const byInvitation = new Map((reservations.data ?? []).map((x): [string, Finger] => [x.invitation_id, { fingerprint_id: Number(x.fingerprint_id), status: x.status, old: true }]))
  return (r: { id: string; invitation_id: string }) => byRequest.get(r.id) ?? byInvitation.get(r.invitation_id)
}

export const REVIEW: Record<string, string> = { PENDING_REVIEW: 'To review', APPROVED: 'Approved', REJECTED: 'Rejected' }
export const ACCOUNT: Record<string, string> = { NOT_STARTED: 'Account is made when the fingerprint is saved', IN_PROGRESS: 'Creating account', COMPLETED: 'Account created', FAILED: 'Account failed' }
export const FINGER: Record<string, string> = {
  RESERVED: 'Waiting for finger', QUEUED: 'Waiting at the reader', CLAIMED: 'At the reader now',
  ENROLLED: 'Finger saved, not linked', LINKED: 'Linked',
}
const METHODS = [['CASH', 'Cash'], ['UPI', 'UPI'], ['CARD', 'Card'], ['BANK_TRANSFER', 'Bank transfer']] as const
export const KIND: Record<string, string> = { GYM: 'Gym', YOGA: 'Yoga', GYM_YOGA: 'Gym + Yoga' }
const chip = 'min-h-11 rounded-full border px-4 text-sm font-semibold aria-checked:border-foreground aria-checked:bg-foreground aria-checked:text-background'

/** The status pill and one-line state of a registration row. */
export function registrationState(r: { status: string; provisioning_status: string }, finger?: Finger) {
  if (r.status === 'REJECTED') return { label: 'Rejected', tone: 'neutral' as const }
  if (r.status === 'PENDING_REVIEW') return { label: 'To review', tone: 'warn' as const }
  if (r.provisioning_status === 'FAILED') return { label: 'Failed', tone: 'bad' as const }
  if (finger?.old && finger.status === 'ENROLLED') return { label: 'Not linked', tone: 'warn' as const }
  return { label: 'Approved', tone: 'good' as const }
}

/** Approving a new member: confirm the plan they picked (or change it) and how they paid, then approve. */
export function ApproveMember({ r, onCancel }: { r: { id: string; chosen_plan: string | null }; onCancel?: () => void }) {
  const plans = useAllPlans()
  const pay = useRecordSignupPayment()
  const decide = useDecideRegistration()
  const [planId, setPlanId] = useState<string>(r.chosen_plan ?? '')
  const [method, setMethod] = useState<(typeof METHODS)[number][0] | ''>('')
  const active = (plans.data ?? []).filter((p) => p.is_active)
  const busy = pay.isPending || decide.isPending
  const approve = () => {
    if (!planId || !method) return
    pay.mutate({ requestId: r.id, planId, method }, { onSuccess: () => decide.mutate({ id: r.id, decision: 'APPROVE' }) })
  }
  return (
    <OpensHere><div className="mt-3 flex flex-col gap-3">
      <div role="radiogroup" aria-label="Plan" className="flex flex-col gap-2">
        {active.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={planId === p.id} onClick={() => setPlanId(p.id)}
            className="flex min-h-12 items-center justify-between gap-3 rounded-[var(--radius-md)] border px-3 py-2 text-left text-sm aria-checked:border-foreground aria-checked:bg-foreground/10">
            <span className="flex items-center gap-2"><PlanKindIcon kind={p.kind} size={16} className="text-muted-foreground" /><span><span className="font-semibold">{p.name}</span> · {KIND[p.kind] ?? p.kind} · {p.duration_days} days{r.chosen_plan === p.id ? ' · their choice' : ''}</span></span>
            <Amount value={formatINR(Number(p.price))} />
          </button>
        ))}
      </div>
      <div role="radiogroup" aria-label="Paid by" className="flex flex-wrap gap-2">
        {METHODS.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={method === v} onClick={() => setMethod(v)} className={chip}>{l}</button>)}
      </div>
      {(pay.isError || decide.isError) && <p role="alert" className="text-sm text-[var(--danger)]">{pay.isError ? actionError(pay.error, 'Couldn’t save the payment. Try again.') : decide.error?.message}</p>}
      {/* A pair shares the row; alone (on the approval page) the button fits its label. */}
      <div className={onCancel ? buttonRow : 'flex'}>
        <button type="button" disabled={!planId || !method || busy} onClick={approve} className={btnCls('primary', 'lg', 'lg:w-fit')}>{busy ? <><Spinner />Approving…</> : 'Approve and record payment'}</button>
        {onCancel && <button type="button" onClick={onCancel} className={btnCls('secondary', 'lg', 'lg:w-fit')}>Cancel</button>}
      </div>
    </div></OpensHere>
  )
}
