import { Prohibit, Trash, ArrowCounterClockwise } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { actionError } from '../staff/staff-api'
import { useArchiveMember, useGroupActions, useGroups, useRestoreMember, useSetBlocked, type DirectoryRow } from '../staff/members-api'

const outline = 'inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold hover:bg-foreground/10 disabled:opacity-50'

/** Owner-only: block or unblock, delete (two steps) or restore. */
export function MemberAdminActions({ member }: { member: DirectoryRow }) {
  const block = useSetBlocked()
  const archive = useArchiveMember()
  const restore = useRestoreMember()
  const navigate = useNavigate()
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const [reason, setReason] = useState('')
  const err = block.error ?? archive.error ?? restore.error

  if (member.member_class === 'DELETED') {
    return (
      <div className="mb-4 rounded-[var(--radius-lg)] border border-[var(--danger)] bg-card p-4">
        <p className="font-semibold">This member is deleted. They cannot log in.</p>
        <button type="button" disabled={restore.isPending} onClick={() => restore.mutate(member.user_id)} className={`${outline} mt-3`}>
          <ArrowCounterClockwise size={18} aria-hidden="true" />
          {restore.isPending ? 'Restoring…' : 'Restore member'}
        </button>
        {err && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{actionError(err, "That didn't work. Try again.")}</p>}
      </div>
    )
  }

  const blocked = member.member_class === 'BLOCKED'
  return (
    <div className="mb-4 flex flex-col gap-3">
      {blocked && <p className="text-sm font-semibold text-[var(--danger)]">Blocked. This member cannot log in or enter.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={block.isPending} onClick={() => block.mutate({ id: member.user_id, blocked: !blocked })} className={outline}>
          <Prohibit size={18} aria-hidden="true" />
          {blocked ? 'Unblock' : 'Block'}
        </button>
        {step === 0 && (
          <button type="button" onClick={() => setStep(1)} className={outline}>
            <Trash size={18} aria-hidden="true" />
            Delete
          </button>
        )}
      </div>
      {step > 0 && (
        <div className="rounded-[var(--radius-lg)] border border-[var(--danger)] bg-card p-4">
          {step === 1 ? (
            <>
              <p className="font-semibold">Delete this member?</p>
              <p className="mt-1 text-sm text-muted-foreground">They will not be able to log in. Their history stays, and you can restore them later from Deleted members.</p>
              <input aria-label="Reason (optional)" placeholder="Reason (optional)" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className="mt-3 h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-4 text-base" />
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => setStep(2)} className="h-11 rounded-full bg-[var(--danger)] px-4 text-sm font-semibold text-black">Yes, continue</button>
                <button type="button" onClick={() => setStep(0)} className={outline}>Keep</button>
              </div>
            </>
          ) : (
            <>
              <p className="font-semibold">Last check: delete {member.full_name ?? 'this member'}?</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={archive.isPending}
                  onClick={() => archive.mutate({ id: member.user_id, reason }, { onSuccess: () => navigate('/owner/members') })}
                  className="h-11 rounded-full bg-[var(--danger)] px-4 text-sm font-semibold text-black disabled:opacity-50"
                >
                  {archive.isPending ? 'Deleting…' : 'Delete member'}
                </button>
                <button type="button" onClick={() => setStep(0)} className={outline}>Cancel</button>
              </div>
            </>
          )}
        </div>
      )}
      {err && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(err, "That didn't work. Try again.")}</p>}
    </div>
  )
}

/** Group chips for one member: tap a chip to remove, pick a group to add. Owner and front desk. */
export function MemberGroupChips({ member }: { member: DirectoryRow }) {
  const groups = useGroups()
  const { add, drop } = useGroupActions()
  const mine = (groups.data ?? []).filter((g) => member.group_ids.includes(g.id))
  const others = (groups.data ?? []).filter((g) => !member.group_ids.includes(g.id))
  if (groups.data && groups.data.length === 0) return null
  return (
    <section aria-label="Groups" className="mb-4">
      <h2 className="mb-2 text-base font-extrabold">Groups</h2>
      <div className="flex flex-wrap gap-2">
        {mine.map((g) => (
          <button key={g.id} type="button" disabled={drop.isPending} onClick={() => drop.mutate({ groupId: g.id, memberId: member.user_id })} aria-label={`Remove from ${g.name}`} className="h-10 rounded-full bg-foreground px-4 text-sm font-semibold text-background">
            {g.name} ×
          </button>
        ))}
        {others.map((g) => (
          <button key={g.id} type="button" disabled={add.isPending} onClick={() => add.mutate({ groupId: g.id, memberId: member.user_id })} aria-label={`Add to ${g.name}`} className="h-10 rounded-full border border-dashed px-4 text-sm font-medium text-muted-foreground hover:text-foreground">
            + {g.name}
          </button>
        ))}
      </div>
    </section>
  )
}
