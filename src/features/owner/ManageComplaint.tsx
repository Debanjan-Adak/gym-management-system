import { useState } from 'react'
import { STATUS_LABEL, type Status } from '../member/complaints/api'
import { useReviewShare, useSetComplaintStatus } from './api'

const statuses = Object.keys(STATUS_LABEL) as Status[]

/** Owner-only controls. The database function re-checks the role; this UI is a convenience. */
export function ManageComplaint({ id, status, visibility }: { id: string; status: Status; visibility: string }) {
  const [next, setNext] = useState<Status>(status)
  const setStatus = useSetComplaintStatus(id)
  const review = useReviewShare(id)

  return (
    <section aria-labelledby="manage" className="mt-5 rounded-[var(--radius-lg)] border bg-card p-4">
      <h2 id="manage" className="text-lg font-extrabold">Manage</h2>

      <div className="mt-3 flex flex-col gap-2">
        <label htmlFor="status" className="text-sm text-muted-foreground">Status</label>
        <select
          id="status"
          value={next}
          onChange={(e) => setNext(e.target.value as Status)}
          className="h-12 rounded-md border border-[var(--border-strong)] bg-background px-3 text-base"
        >
          {statuses.map((s) => (
            <option key={s} value={s}>{STATUS_LABEL[s]}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={setStatus.isPending || next === status}
          onClick={() => setStatus.mutate(next)}
          className="h-12 rounded-full bg-accent px-6 font-semibold text-accent-foreground disabled:opacity-50"
        >
          {setStatus.isPending ? 'Saving…' : 'Update status'}
        </button>
        <p className="text-xs text-muted-foreground">The member is notified when the status changes.</p>
        {setStatus.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't update the status. Please try again.</p>}
      </div>

      {visibility === 'COMMUNITY_PENDING' && (
        <div className="mt-5 flex flex-col gap-2 border-t pt-4">
          <p className="text-sm">The member asked to share this with other members. Sharing makes the title and text visible to every member.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" disabled={review.isPending} onClick={() => review.mutate(true)} className="h-12 flex-1 rounded-full bg-primary px-5 font-semibold text-primary-foreground disabled:opacity-50">
              Share with members
            </button>
            <button type="button" disabled={review.isPending} onClick={() => review.mutate(false)} className="h-12 flex-1 rounded-full border px-5 font-semibold disabled:opacity-50">
              Keep private
            </button>
          </div>
          {review.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save your decision. Please try again.</p>}
        </div>
      )}
    </section>
  )
}
