import { Trash } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { STATUS_LABEL, type Status } from '../member/complaints/api'
import { useDeleteComplaint, useReviewShare, useSetComplaintStatus } from './api'
import { OwnerActionTaken } from './ComplaintAction'
import { buttonRow } from '@/components/shared/Field'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

const statuses = Object.keys(STATUS_LABEL) as Status[]
const FILL: Record<Status, string> = { SUBMITTED: 'bg-[var(--status-warn)]', UNDER_REVIEW: 'bg-[var(--status-info)]', IN_PROGRESS: 'bg-[var(--status-info)]', RESOLVED: 'bg-[var(--status-good)]', REJECTED: 'bg-[var(--status-bad)]' }

/** Owner-only controls. The database function re-checks the role; this UI is a convenience. */
export function ManageComplaint({ id, status, visibility }: { id: string; status: Status; visibility: string }) {
  const navigate = useNavigate()
  const [deleting, setDeleting] = useState(false)
  const setStatus = useSetComplaintStatus(id)
  const review = useReviewShare(id)
  const del = useDeleteComplaint(id)

  return (
    <section aria-labelledby="manage" className="kit-tone-ink kit-card flex flex-col gap-4 rounded-[var(--radius-lg)] p-4">
      <div>
        <h2 id="manage" className="mb-2 text-lg font-extrabold leading-6">Status</h2>
        <div role="radiogroup" aria-labelledby="manage" className="flex flex-wrap gap-2">
          {statuses.map((s) => {
            const on = s === (setStatus.isPending ? setStatus.variables : status)
            return (
              <button key={s} type="button" role="radio" aria-checked={on} disabled={setStatus.isPending} onClick={() => { if (!on) setStatus.mutate(s) }}
                className={`kit-press inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-base font-bold ${on ? `${FILL[s]} text-white` : 'bg-foreground/10'}`}>
                {on && setStatus.isPending && <Spinner />}{STATUS_LABEL[s]}
              </button>
            )
          })}
        </div>
        {setStatus.isError && <p role="alert" className="mt-2 text-base text-[var(--danger)]">Couldn’t change the status. Try again.</p>}
      </div>

      <OwnerActionTaken id={id} onResolve={status === 'RESOLVED' || status === 'REJECTED' ? undefined : () => setStatus.mutate('RESOLVED')} />

      {visibility === 'COMMUNITY_PENDING' && (
        <div className="flex flex-col gap-3">
          <p className="font-bold">Share with members?</p>
          <div className={buttonRow}>
            <button type="button" disabled={review.isPending} onClick={() => review.mutate(true)} className={btn('secondary', 'lg')}>Share</button>
            <button type="button" disabled={review.isPending} onClick={() => review.mutate(false)} className={btn('secondary', 'lg')}>Keep private</button>
          </div>
          {review.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save your decision. Try again.</p>}
        </div>
      )}

      <button type="button" onClick={() => setDeleting(true)} className={btn('quiet', 'lg', 'self-start text-[var(--danger)]')}>
        <Trash size={20} weight="fill" aria-hidden="true" />
        Delete complaint
      </button>

      <ConfirmSheet
        open={deleting}
        title="Delete this complaint?"
        body={
          <>
            Removes the complaint and its messages for good. This cannot be undone.
            {del.isError && <span role="alert" className="mt-2 block text-sm text-[var(--danger)]">Couldn't delete it. Try again.</span>}
          </>
        }
        confirmLabel={del.isPending ? 'Deleting…' : 'Delete'}
        danger
        pending={del.isPending}
        onConfirm={() => del.mutate(undefined, { onSuccess: () => navigate('/owner/complaints', { replace: true }) })}
        onClose={() => setDeleting(false)}
      />
    </section>
  )
}
