import { Trash } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { STATUS_LABEL, type Status } from '../member/complaints/api'
import { useDeleteComplaint, useReviewShare, useSetComplaintStatus } from './api'
import { OwnerActionTaken } from './ComplaintAction'
import { buttonRow } from '@/components/shared/Field'
import { Select } from '@/components/shared/Select'
import { Spinner } from '@/components/ui/spinner'

const statuses = Object.keys(STATUS_LABEL) as Status[]

/** Two steps on purpose: delete is permanent. */
function DeleteComplaint({ id }: { id: string }) {
  const navigate = useNavigate()
  const del = useDeleteComplaint(id)
  const [confirming, setConfirming] = useState(false)

  return (
    <div className="mt-5 border-t pt-4">
      {!confirming ? (
        <button type="button" onClick={() => setConfirming(true)} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-[var(--danger)] px-5 font-semibold text-[var(--danger)] lg:w-fit">
          <Trash size={20} aria-hidden="true" />
          Delete complaint
        </button>
      ) : (
        <div role="alertdialog" aria-labelledby="delete-title" className="rounded-[var(--radius-lg)] border border-[var(--danger)] p-4">
          <p id="delete-title" className="font-semibold">Delete this complaint for good?</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Removes the complaint and its messages for good. This cannot be undone.
          </p>
          {del.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn't delete it. Try again.</p>}
          <div className={`mt-3 ${buttonRow}`}>
            <button
              type="button"
              disabled={del.isPending}
              onClick={() => del.mutate(undefined, { onSuccess: () => navigate('/owner/complaints', { replace: true }) })}
              className="h-12 rounded-full bg-[var(--danger)] px-5 font-semibold text-black disabled:opacity-50"
            >
              {del.isPending ? <><Spinner />Deleting…</> : 'Yes, delete it'}
            </button>
            <button type="button" disabled={del.isPending} onClick={() => setConfirming(false)} className="h-12 rounded-full border px-5 font-semibold">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Owner-only controls. The database function re-checks the role; this UI is a convenience. */
export function ManageComplaint({ id, status, visibility }: { id: string; status: Status; visibility: string }) {
  const [next, setNext] = useState<Status>(status)
  const setStatus = useSetComplaintStatus(id)
  const review = useReviewShare(id)

  return (
    <section aria-labelledby="manage" className="mt-5 rounded-[var(--radius-lg)] border bg-card p-4 lg:mt-0 lg:p-5">
      <h2 id="manage" className="text-lg font-extrabold">Manage</h2>

      <div className="mt-3 flex flex-col gap-2">
        <label htmlFor="status" className="text-sm text-muted-foreground">Status</label>
        {/* The select and its Save share one line when there is room; on a narrow phone Save wraps under it. */}
        <div className="flex flex-wrap gap-2">
        <Select
          id="status"
          value={next}
          onChange={(e) => setNext(e.target.value as Status)}
          className="h-12 min-w-44 flex-1 rounded-full border border-[var(--border-strong)] bg-background px-5 text-base"
        >
          {statuses.map((s) => (
            <option key={s} value={s}>{STATUS_LABEL[s]}</option>
          ))}
        </Select>
        <button
          type="button"
          disabled={setStatus.isPending || next === status}
          onClick={() => setStatus.mutate(next)}
          className="h-12 shrink-0 rounded-full bg-accent px-6 font-semibold text-accent-foreground disabled:opacity-50"
        >
          {setStatus.isPending ? <><Spinner />Saving…</> : 'Save'}
        </button>
        </div>
        {setStatus.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't update the status. Try again.</p>}
      </div>

      <OwnerActionTaken id={id} />

      {visibility === 'COMMUNITY_PENDING' && (
        <div className="mt-5 flex flex-col gap-2 border-t pt-4">
          <p className="text-sm">The member asked to share this. It would become visible to every member.</p>
          <div className={buttonRow}>
            <button type="button" disabled={review.isPending} onClick={() => review.mutate(true)} className="h-12 rounded-full bg-primary px-5 font-semibold text-primary-foreground disabled:opacity-50">
              Share with members
            </button>
            <button type="button" disabled={review.isPending} onClick={() => review.mutate(false)} className="h-12 rounded-full border px-5 font-semibold disabled:opacity-50">
              Keep private
            </button>
          </div>
          {review.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save your decision. Try again.</p>}
        </div>
      )}

      <DeleteComplaint id={id} />
    </section>
  )
}
