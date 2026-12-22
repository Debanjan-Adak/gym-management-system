import { Plus } from '@phosphor-icons/react'
import { Row, RowGroup } from '@/components/kit'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Sheet } from '@/components/shared/Sheet'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import {
  actionError, useCancelSubscription, useFreeze, useMemberSubscriptions, useOpenFreezes, useUnfreeze,
} from './staff-api'
import { addDays, todayIst } from '@/features/owner/ist'
import { buttonRow, Field, SelectField } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'
import { useLocation, useNavigate } from 'react-router'
import { newBillPath } from './NewBillFlow'
import { btn as btnCls } from '@/components/shared/styles'

const STATUS: Record<string, string> = {
  ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', PENDING_PAYMENT: 'Awaiting payment', EXPIRED: 'Expired', CANCELLED: 'Cancelled',
}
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
  return (
    <Row
      title="Free yoga classes"
      line={adjust.isError ? 'Couldn’t change' : `${sub.yoga_classes_left} left`}
      menu={
        <div className="flex shrink-0 gap-2">
          <button type="button" aria-label="Remove a yoga class" disabled={adjust.isPending || sub.yoga_classes_left <= 0} onClick={() => adjust.mutate(-1)} className={btnCls('secondary', 'icon')}>−</button>
          <button type="button" aria-label="Add a yoga class" disabled={adjust.isPending} onClick={() => adjust.mutate(1)} className={btnCls('secondary', 'icon')}>+</button>
        </div>
      }
    />
  )
}

function SubRow({ sub, resumesOn }: { sub: Sub; resumesOn?: string }) {
  const freeze = useFreeze()
  const unfreeze = useUnfreeze()
  const cancel = useCancelSubscription()
  const [mode, setMode] = useState<'view' | 'freeze' | 'cancel' | null>(null)
  const [days, setDays] = useState('7')
  const [reason, setReason] = useState('')
  const err = freeze.error ?? unfreeze.error ?? cancel.error
  const live = sub.status !== 'EXPIRED' && sub.status !== 'CANCELLED'
  const dates = `${dateOf(sub.start_date)} to ${dateOf(sub.end_date)}`
  const status = { label: STATUS[sub.status] ?? sub.status, tone: sub.status === 'ACTIVE' ? 'good' as const : sub.status === 'EXPIRED' || sub.status === 'CANCELLED' ? 'neutral' as const : 'warn' as const }
  const close = () => setMode(null)
  const error = err && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(err, "That didn't work. Try again.")}</p>

  return (
    <>
      <Row
        title={sub.plan_name_snapshot}
        line={sub.status === 'FROZEN' && resumesOn ? `Resumes ${dateOf(resumesOn)}` : dates}
        status={status}
        onClick={() => setMode('view')}
        menu={live ? (
          <RowMenu label={`Actions for ${sub.plan_name_snapshot}`}>
            {(shut) => (
              <>
                {sub.status === 'ACTIVE' && <MenuItem onClick={() => { shut(); setMode('freeze') }}>Freeze</MenuItem>}
                {sub.status === 'FROZEN' && <MenuItem disabled={unfreeze.isPending} onClick={() => { shut(); unfreeze.mutate(sub.id) }}>Resume now</MenuItem>}
                <MenuItem danger onClick={() => { shut(); setMode('cancel') }}>Cancel membership</MenuItem>
              </>
            )}
          </RowMenu>
        ) : undefined}
      />
      {sub.status === 'ACTIVE' && sub.plan_kind === 'GYM' && <YogaClasses sub={sub} />}
      {err && !mode && <li>{error}</li>}
      <Sheet open={mode === 'view'} onClose={close} title={sub.plan_name_snapshot}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-base">
          {[
            ['Status', status.label],
            ['Type', KIND[sub.plan_kind] ?? sub.plan_kind],
            ['Dates', dates],
            ['Price', formatINR(Number(sub.final_amount ?? 0))],
            ...(sub.status === 'FROZEN' && resumesOn ? [['Resumes', dateOf(resumesOn)]] : []),
            ...(sub.notes ? [['Note', sub.notes]] : []),
          ].map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="min-w-0 text-right font-semibold [overflow-wrap:anywhere]">{v}</dd>
            </div>
          ))}
        </dl>
      </Sheet>
      <Sheet open={mode === 'freeze'} onClose={close} title="Freeze membership">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            freeze.mutate({ id: sub.id, resumeOn: addDays(todayIst(), Number(days)), reason: reason.trim() }, { onSuccess: close })
          }}
        >
          <SelectField label="Freeze length" value={days} onChange={(e) => setDays(e.target.value)}>
            {[3, 7, 10, 14, 21, 30].map((d) => (
              <option key={d} value={d}>{d} days (resumes {dateOf(addDays(todayIst(), d))})</option>
            ))}
          </SelectField>
          <Field label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          {error}
          <div className={buttonRow}>
            <button type="submit" disabled={freeze.isPending} className={btnCls('primary', 'lg', 'lg:w-fit')}>{freeze.isPending ? <><Spinner />Freezing…</> : 'Freeze'}</button>
            <button type="button" onClick={close} className={btnCls('secondary', 'lg', 'lg:w-fit')}>Back</button>
          </div>
        </form>
      </Sheet>
      <Sheet open={mode === 'cancel'} onClose={close} title="Cancel membership">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            cancel.mutate({ id: sub.id, reason: reason.trim() }, { onSuccess: close })
          }}
        >
          <p className="text-base">Cancel this membership? This cannot be undone.</p>
          <Field label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          {error}
          <div className={buttonRow}>
            <button type="submit" disabled={cancel.isPending} className={btnCls('dangerSolid', 'lg', 'lg:w-fit')}>{cancel.isPending ? <><Spinner />Cancelling…</> : 'Cancel membership'}</button>
            <button type="button" onClick={close} className={btnCls('secondary', 'lg', 'lg:w-fit')}>Keep it</button>
          </div>
        </form>
      </Sheet>
    </>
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
    <div className="flex flex-col gap-3">
      {subs.isPending ? (
        <RowGroup title="Memberships" loading skeletonRows={2} />
      ) : subs.isError ? (
        <p role="alert" className="flex flex-wrap items-center gap-3 text-base">Couldn&apos;t load memberships. <button type="button" onClick={() => subs.refetch()} className={btnCls('secondary', 'md')}>Try again</button></p>
      ) : (
        <RowGroup
          title="Memberships"
          action={{ label: 'Sell or renew a membership', Icon: Plus, onClick: () => navigate(newBillPath(pathname, memberId)) }}
          empty="No memberships yet"
        >
          {subs.data.map((s) => (
            <SubRow key={s.id} sub={s} resumesOn={freezes.data?.get(s.id)?.scheduled_resume_on} />
          ))}
        </RowGroup>
      )}
    </div>
  )
}
