import { ListSkeleton } from '@/components/shared/Skeleton'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Amount, Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { PlanKindIcon } from '@/components/shared/PlanKindIcon'
import { AddAction } from '@/components/shared/ListToolbar'
import { OpensHere } from '@/components/shared/OpensHere'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import {
  actionError, useCancelSubscription, useFreeze, useMemberSubscriptions, useOpenFreezes, useUnfreeze,
} from './staff-api'
import { Select } from '@/components/shared/Select'
import { addDays, todayIst } from '@/features/owner/ist'
import { buttonRow, Field } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'
import { useLocation, useNavigate } from 'react-router'
import { newBillPath } from './NewBillFlow'

const STATUS: Record<string, string> = {
  ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', PENDING_PAYMENT: 'Awaiting payment', EXPIRED: 'Expired', CANCELLED: 'Cancelled',
}
const field = 'h-12 w-full rounded-full border border-[var(--border-strong)] bg-background px-4 text-base transition-[border-color,background-color] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-foreground/5 focus:border-foreground'
const btn = 'h-12 rounded-full px-4 text-sm font-semibold disabled:opacity-50 lg:w-fit'

const dateOf = (d: string) => shortDate(d)

type Sub = NonNullable<ReturnType<typeof useMemberSubscriptions>['data']>[number]

const KIND: Record<string, string> = { GYM: 'Gym', YOGA: 'Yoga', GYM_YOGA: 'Gym + Yoga' }

/** Free yoga classes on a gym plan: shown with − and + for the owner or front desk. */
function YogaClasses({ sub }: { sub: Sub }) {
  const qc = useQueryClient()
  const adjust = useMutation({
    mutationFn: async (delta: number) => {
      const { error } = await supabase.rpc('staff_adjust_yoga_classes', { p_member: sub.member_user_id, p_delta: delta })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['staff', 'subscriptions'] }),
  })
  const btn = 'grid size-11 place-items-center rounded-full border text-lg font-semibold hover:bg-foreground/10 disabled:opacity-40'
  return (
    <div className="flex items-center gap-3">
      <span className="min-w-0 flex-1 text-sm">Free yoga classes left: <span className="font-semibold tabular-nums">{sub.yoga_classes_left}</span></span>
      <button type="button" aria-label="Remove a yoga class" disabled={adjust.isPending || sub.yoga_classes_left <= 0} onClick={() => adjust.mutate(-1)} className={btn}>−</button>
      <button type="button" aria-label="Add a yoga class" disabled={adjust.isPending} onClick={() => adjust.mutate(1)} className={btn}>+</button>
      {adjust.isError && <span role="alert" className="text-sm text-[var(--danger)]">Couldn’t change</span>}
    </div>
  )
}

function SubRow({ sub, resumesOn }: { sub: Sub; resumesOn?: string }) {
  const freeze = useFreeze()
  const unfreeze = useUnfreeze()
  const cancel = useCancelSubscription()
  const [mode, setMode] = useState<'freeze' | 'cancel' | null>(null)
  const [days, setDays] = useState('7')
  const [reason, setReason] = useState('')
  const err = freeze.error ?? unfreeze.error ?? cancel.error
  const live = sub.status !== 'EXPIRED' && sub.status !== 'CANCELLED'
  const meta = [KIND[sub.plan_kind] ?? sub.plan_kind, `${dateOf(sub.start_date)} to ${dateOf(sub.end_date)}`, sub.status === 'FROZEN' && resumesOn ? `resumes ${dateOf(resumesOn)}` : null, sub.notes].filter(Boolean).join(' · ')

  return (
    <CompactRow
      avatar={<Avatar><PlanKindIcon kind={sub.plan_kind} size={18} /></Avatar>}
      title={sub.plan_name_snapshot}
      tag={<RowTag tone={sub.status === 'ACTIVE' ? 'good' : sub.status === 'EXPIRED' || sub.status === 'CANCELLED' ? 'neutral' : 'warn'}>{STATUS[sub.status] ?? sub.status}</RowTag>}
      meta={meta}
      value={
        <span className="flex items-center gap-1">
          <Amount value={formatINR(Number(sub.final_amount ?? 0))} />
          {live && (
            <RowMenu label={`Actions for ${sub.plan_name_snapshot}`}>
              {(close) => (
                <>
                  {sub.status === 'ACTIVE' && <MenuItem onClick={() => { close(); setMode('freeze') }}>Freeze</MenuItem>}
                  {sub.status === 'FROZEN' && <MenuItem disabled={unfreeze.isPending} onClick={() => { close(); unfreeze.mutate(sub.id) }}>Resume now</MenuItem>}
                  <MenuItem danger onClick={() => { close(); setMode('cancel') }}>Cancel membership</MenuItem>
                </>
              )}
            </RowMenu>
          )}
        </span>
      }
      below={
        (mode || err || (sub.status === 'ACTIVE' && sub.plan_kind === 'GYM')) && (
          <>
            {sub.status === 'ACTIVE' && sub.plan_kind === 'GYM' && <YogaClasses sub={sub} />}
            {mode === 'freeze' && (
              <OpensHere title="Freeze membership" onClose={() => setMode(null)}>
                <form
                  className="flex flex-col gap-4"
                  onSubmit={(e) => {
                    e.preventDefault()
                    freeze.mutate({ id: sub.id, resumeOn: addDays(todayIst(), Number(days)), reason: reason.trim() }, { onSuccess: () => setMode(null) })
                  }}
                >
                  <label className="flex flex-col gap-2 text-sm">
                    Freeze length
                    <Select value={days} onChange={(e) => setDays(e.target.value)} className={field}>
                      {[3, 7, 10, 14, 21, 30].map((d) => (
                        <option key={d} value={d}>{d} days (resumes {dateOf(addDays(todayIst(), d))})</option>
                      ))}
                    </Select>
                  </label>
                  <Field label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
                  <div className={buttonRow}>
                    <button type="submit" disabled={freeze.isPending} className={`${btn} bg-accent text-accent-foreground`}>{freeze.isPending ? <><Spinner />Freezing…</> : 'Freeze'}</button>
                    <button type="button" onClick={() => setMode(null)} className={`${btn} border`}>Back</button>
                  </div>
                </form>
              </OpensHere>
            )}
            {mode === 'cancel' && (
              <OpensHere title="Cancel membership" onClose={() => setMode(null)}>
                <form
                  className="flex flex-col gap-4"
                  onSubmit={(e) => {
                    e.preventDefault()
                    cancel.mutate({ id: sub.id, reason: reason.trim() }, { onSuccess: () => setMode(null) })
                  }}
                >
                  <p className="text-sm">Cancel this membership? This cannot be undone.</p>
                  <Field label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
                  <div className={buttonRow}>
                    <button type="submit" disabled={cancel.isPending} className={`${btn} bg-[var(--danger)] text-black`}>{cancel.isPending ? <><Spinner />Cancelling…</> : 'Cancel membership'}</button>
                    <button type="button" onClick={() => setMode(null)} className={`${btn} border`}>Keep it</button>
                  </div>
                </form>
              </OpensHere>
            )}
            {err && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(err, "That didn't work. Try again.")}</p>}
          </>
        )
      }
    />
  )
}

/** Everything staff do about one member's membership: sell or renew, freeze, resume, cancel. */
export function MembershipPanel({ memberId }: { memberId: string; owner?: boolean }) {
  const subs = useMemberSubscriptions(memberId)
  const frozenIds = (subs.data ?? []).filter((s) => s.status === 'FROZEN').map((s) => s.id)
  const freezes = useOpenFreezes(frozenIds)

  const { pathname } = useLocation()
  const navigate = useNavigate()

  return (
    <div className="mb-4 flex flex-col gap-3">
      {subs.isPending ? (
        <ListSkeleton rows={2} />
      ) : subs.isError ? (
        <p role="alert" className="text-sm">Couldn&apos;t load memberships. <button onClick={() => subs.refetch()} className="underline">Try again</button></p>
      ) : (
        <ListCard
          title="Memberships"
          actions={<AddAction label="Sell or renew a membership" text="Sell or renew" onClick={() => navigate(newBillPath(pathname, memberId))} />}
          empty={subs.data.length === 0 ? 'No memberships yet' : undefined}
        >
          {subs.data.map((s) => (
            <SubRow key={s.id} sub={s} resumesOn={freezes.data?.get(s.id)?.scheduled_resume_on} />
          ))}
        </ListCard>
      )}
    </div>
  )
}
