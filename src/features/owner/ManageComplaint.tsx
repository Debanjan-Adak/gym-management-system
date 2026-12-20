import { Trash } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { STATUS_LABEL, type Status } from '../member/complaints/api'
import { useDeleteComplaint, useReviewShare, useSetComplaintStatus } from './api'
import { OwnerActionTaken } from './ComplaintAction'
import { buttonRow, SelectField } from '@/components/shared/Field'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Sheet } from '@/components/shared/Sheet'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

const statuses = Object.keys(STATUS_LABEL) as Status[]

// The next step for each status, so the usual move is one tap. Any other status is under "Set status".
const NEXT: Record<Status, { to: Status; label: string }> = {
  SUBMITTED: { to: 'UNDER_REVIEW', label: 'Start review' },
  UNDER_REVIEW: { to: 'IN_PROGRESS', label: 'Start work' },
  IN_PROGRESS: { to: 'RESOLVED', label: 'Mark resolved' },
  RESOLVED: { to: 'IN_PROGRESS', label: 'Reopen' },
  REJECTED: { to: 'UNDER_REVIEW', label: 'Reopen' },
}

/** The one main action of the complaint page, in the hero: move it to its next status. */
export function NextStepButton({ id, status }: { id: string; status: Status }) {
  const setStatus = useSetComplaintStatus(id)
  const next = NEXT[status]
  return (
    <div className="flex flex-col gap-2">
      <button type="button" disabled={setStatus.isPending} onClick={() => setStatus.mutate(next.to)} className={btn('primary', 'cta', 'lg:w-fit')}>
        {setStatus.isPending ? <><Spinner />Saving…</> : next.label}
      </button>
      {setStatus.isError && <p role="alert" className="text-sm font-semibold">Couldn't update the status. Try again.</p>}
    </div>
  )
}

/** Owner-only controls. The database function re-checks the role; this UI is a convenience. */
export function ManageComplaint({ id, status, visibility }: { id: string; status: Status; visibility: string }) {
  const navigate = useNavigate()
  const [picking, setPicking] = useState(false)
  const [next, setNext] = useState<Status>(status)
  const [deleting, setDeleting] = useState(false)
  const setStatus = useSetComplaintStatus(id)
  const review = useReviewShare(id)
  const del = useDeleteComplaint(id)

  return (
    <section aria-labelledby="manage" className="flex flex-col gap-4 rounded-[var(--radius-lg)] bg-[var(--surface)] p-3">
      <h2 id="manage" className="px-1 pt-1 text-lg font-extrabold leading-none">Manage</h2>

      {visibility === 'COMMUNITY_PENDING' && (
        <div className="flex flex-col gap-3 rounded-[1.25rem] bg-[var(--surface-2)] p-3">
          <p className="font-bold">Share with members?</p>
          <div className={buttonRow}>
            <button type="button" disabled={review.isPending} onClick={() => review.mutate(true)} className={btn('secondary', 'lg')}>Share</button>
            <button type="button" disabled={review.isPending} onClick={() => review.mutate(false)} className={btn('secondary', 'lg')}>Keep private</button>
          </div>
          {review.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save your decision. Try again.</p>}
        </div>
      )}

      <OwnerActionTaken id={id} />

      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => { setNext(status); setPicking(true) }} className={btn('secondary', 'lg')}>Set status</button>
        <button type="button" onClick={() => setDeleting(true)} className={btn('danger', 'lg')}>
          <Trash size={20} aria-hidden="true" />
          Delete complaint
        </button>
      </div>

      <Sheet
        open={picking}
        onClose={() => setPicking(false)}
        title="Set status"
        footer={
          <button
            type="button"
            disabled={setStatus.isPending || next === status}
            onClick={() => setStatus.mutate(next, { onSuccess: () => setPicking(false) })}
            className={btn('primary', 'lg')}
          >
            {setStatus.isPending ? <><Spinner />Saving…</> : 'Save'}
          </button>
        }
      >
        <SelectField label="Status" value={next} onChange={(e) => setNext(e.target.value as Status)}>
          {statuses.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </SelectField>
        {setStatus.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn't update the status. Try again.</p>}
      </Sheet>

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
