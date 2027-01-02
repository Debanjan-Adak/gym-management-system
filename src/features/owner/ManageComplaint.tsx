import { Trash } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { STATUS_LABEL, type Status } from '../member/complaints/api'
import { useDeleteComplaint, useReviewShare, useSetComplaintStatus } from './api'
import { OwnerActionTaken } from './ComplaintAction'
import { useComplaintAction, useSetComplaintAction } from './complaints-api'
import { useUnsaved } from '@/components/shared/Window'
import { toast } from '@/lib/toast'
import { buttonRow } from '@/components/shared/Field'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { pickByKey, tabStop } from '@/lib/roving'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

const statuses = Object.keys(STATUS_LABEL) as Status[]
const FILL: Record<Status, string> = { SUBMITTED: 'bg-[var(--status-warn)]', UNDER_REVIEW: 'bg-[var(--status-info)]', IN_PROGRESS: 'bg-[var(--status-info)]', RESOLVED: 'bg-[var(--status-good)]', REJECTED: 'bg-[var(--status-bad)]' }

/** Owner-only controls. The status and the reply are only drafts until Save, because saving notifies the member. The database function re-checks the role; this UI is a convenience. */
export function ManageComplaint({ id, status, visibility }: { id: string; status: Status; visibility: string }) {
  const navigate = useNavigate()
  const [deleting, setDeleting] = useState(false)
  const setStatus = useSetComplaintStatus(id)
  const action = useComplaintAction(id)
  const setAction = useSetComplaintAction(id)
  const written = action.data?.action_taken ?? ''
  const [picked, setPicked] = useState(status)
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? written
  const newText = text.trim() !== '' && text.trim() !== written
  const newStatus = picked !== status
  const saving = setAction.isPending || setStatus.isPending
  useUnsaved(newText || newStatus)
  const save = async () => {
    try {
      if (newText) { await setAction.mutateAsync(text); setDraft(null) }
      if (newStatus) await setStatus.mutateAsync(picked)
      toast({ tone: 'done', title: 'Saved and sent' })
    } catch { /* the message under the button says so */ }
  }
  const review = useReviewShare(id)
  const [sharing, setSharing] = useState<'share' | 'private' | null>(null)
  const del = useDeleteComplaint(id)

  return (
    <section aria-labelledby="manage" className="kit-tone-ink kit-card flex flex-col gap-4 rounded-[var(--radius-lg)] p-4">
      <div>
        <h2 id="manage" className="mb-2 text-lg font-extrabold leading-6">Status</h2>
        <div role="radiogroup" aria-labelledby="manage" onKeyDown={pickByKey} className="flex flex-wrap gap-2">
          {statuses.map((s) => {
            const on = s === picked
            return (
              <button key={s} type="button" role="radio" aria-checked={on} tabIndex={s === tabStop(statuses, picked) ? 0 : -1} disabled={saving} onClick={() => setPicked(s)}
                className={`kit-press inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-base font-bold ${on ? `${FILL[s]} text-[var(--status-fg)]` : 'bg-foreground/10'}`}>
                {STATUS_LABEL[s]}
              </button>
            )
          })}
        </div>
      </div>

      <OwnerActionTaken id={id} text={text} onText={setDraft} />
      <button type="button" disabled={saving || !(newText || newStatus)} onClick={save} className={btn('primary', 'lg')}>
        {saving ? <><Spinner />Saving…</> : 'Save and notify member'}
      </button>
      {(setAction.isError || setStatus.isError) && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save everything. Try again.</p>}

      {visibility === 'COMMUNITY_PENDING' && (
        <div className="flex flex-col gap-3">
          <p className="font-bold">Share with members?</p>
          <div className={buttonRow}>
            <button type="button" disabled={review.isPending} onClick={() => setSharing('share')} className={btn('secondary', 'lg')}>Share</button>
            <button type="button" disabled={review.isPending} onClick={() => setSharing('private')} className={btn('secondary', 'lg')}>Keep private</button>
          </div>
          {review.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save your decision. Try again.</p>}
        </div>
      )}

      <button type="button" onClick={() => setDeleting(true)} className={btn('quiet', 'lg', 'self-start text-[var(--danger)]')}>
        <Trash size={20} weight="fill" aria-hidden="true" />
        Delete complaint
      </button>

      <ConfirmSheet
        open={!!sharing}
        title={sharing === 'share' ? 'Share with all members?' : 'Keep this private?'}
        body="The member who wrote it gets a notification."
        confirmLabel={sharing === 'share' ? 'Share' : 'Keep private'}
        pending={review.isPending}
        onConfirm={() => {
          const share = sharing === 'share'
          review.mutate(share, { onSuccess: () => toast({ tone: 'done', title: share ? 'Shared with members' : 'Kept private' }) })
          setSharing(null)
        }}
        onClose={() => setSharing(null)}
      />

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
