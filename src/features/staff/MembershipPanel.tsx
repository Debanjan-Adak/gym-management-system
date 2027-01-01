import { Plus } from '@phosphor-icons/react'
import { Row, RowGroup } from '@/components/kit'
import { useState } from 'react'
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
import { openNewBill } from './windows'
import { cardSub, isLive } from './plan-card'
import { btn as btnCls } from '@/components/shared/styles'

const STATUS: Record<string, string> = {
  ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', PENDING_PAYMENT: 'Awaiting payment', EXPIRED: 'Expired', CANCELLED: 'Cancelled',
}
const dateOf = (d: string) => shortDate(d)

type Sub = NonNullable<ReturnType<typeof useMemberSubscriptions>['data']>[number]

const KIND: Record<string, string> = { GYM: 'Gym', YOGA: 'Yoga', GYM_YOGA: 'Gym + Yoga' }

/** Pausing a plan: how long, and why. Used by the plan card and by each membership's menu. */
export function FreezeSheet({ id, open, onClose }: { id: string; open: boolean; onClose: () => void }) {
  const freeze = useFreeze()
  const [days, setDays] = useState('7')
  const [reason, setReason] = useState('')
  return (
    <Sheet open={open} onClose={onClose} title="Freeze membership">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          freeze.mutate({ id, resumeOn: addDays(todayIst(), Number(days)), reason: reason.trim() }, { onSuccess: onClose })
        }}
      >
        <SelectField label="Freeze length" value={days} onChange={(e) => setDays(e.target.value)}>
          {[3, 7, 10, 14, 21, 30].map((d) => (
            <option key={d} value={d}>{d} days (resumes {dateOf(addDays(todayIst(), d))})</option>
          ))}
        </SelectField>
        <Field label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
        {freeze.error && <p role="alert" className="text-base text-[var(--danger)]">{actionError(freeze.error, "That didn't work. Try again.")}</p>}
        <div className={buttonRow}>
          <button type="submit" disabled={freeze.isPending} className={btnCls('primary', 'lg', 'lg:w-fit')}>{freeze.isPending ? <><Spinner />Freezing…</> : 'Freeze'}</button>
          <button type="button" onClick={onClose} className={btnCls('secondary', 'lg', 'lg:w-fit')}>Back</button>
        </div>
      </form>
    </Sheet>
  )
}

export type SubMode = 'view' | 'freeze' | 'cancel' | null

const statusOf = (sub: Sub) => ({ label: STATUS[sub.status] ?? sub.status, tone: sub.status === 'ACTIVE' ? 'good' as const : sub.status === 'EXPIRED' || sub.status === 'CANCELLED' ? 'neutral' as const : 'warn' as const })
const datesOf = (sub: Sub) => `${dateOf(sub.start_date)} to ${dateOf(sub.end_date)}`

/** One membership's windows: its details, freezing it and cancelling it. The list and the plan card share them. */
export function SubSheets({ sub, resumesOn, mode, onClose, cancel }: { sub: Sub; resumesOn?: string; mode: SubMode; onClose: () => void; cancel: ReturnType<typeof useCancelSubscription> }) {
  const [reason, setReason] = useState('')
  const status = statusOf(sub)
  return (
    <>
      <Sheet open={mode === 'view'} onClose={onClose} title={sub.plan_name_snapshot}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-base">
          {[
            ['Status', status.label],
            ['Type', KIND[sub.plan_kind] ?? sub.plan_kind],
            ['Dates', datesOf(sub)],
            ...(isLive(sub) && sub.plan_kind === 'GYM' ? [['Yoga classes', `${sub.yoga_classes_left} left`]] : []),
            ['Price', formatINR(Number(sub.final_amount ?? 0))],
            ...(sub.status === 'FROZEN' && resumesOn ? [['Resumes', dateOf(resumesOn)]] : []),
            ...(sub.notes ? [['Note', sub.notes]] : []),
          ].map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className={`min-w-0 text-right font-semibold [overflow-wrap:anywhere] ${k === 'Price' ? 'money' : ''}`}>{v}</dd>
            </div>
          ))}
        </dl>
      </Sheet>
      <FreezeSheet id={sub.id} open={mode === 'freeze'} onClose={onClose} />
      <Sheet open={mode === 'cancel'} onClose={onClose} title="Cancel membership">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            cancel.mutate({ id: sub.id, reason: reason.trim() }, { onSuccess: onClose })
          }}
        >
          <p className="text-base">Cancel this membership? This cannot be undone.</p>
          <Field label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          {cancel.error && <p role="alert" className="text-base text-[var(--danger)]">{actionError(cancel.error, "That didn't work. Try again.")}</p>}
          <div className={buttonRow}>
            <button type="submit" disabled={cancel.isPending} className={btnCls('dangerSolid', 'lg', 'lg:w-fit')}>{cancel.isPending ? <><Spinner />Cancelling…</> : 'Cancel membership'}</button>
            <button type="button" onClick={onClose} className={btnCls('secondary', 'lg', 'lg:w-fit')}>Keep it</button>
          </div>
        </form>
      </Sheet>
    </>
  )
}

function SubRow({ sub, resumesOn }: { sub: Sub; resumesOn?: string }) {
  const unfreeze = useUnfreeze()
  const cancel = useCancelSubscription()
  const [mode, setMode] = useState<SubMode>(null)
  const err = unfreeze.error ?? cancel.error

  return (
    <>
      <Row
        title={sub.plan_name_snapshot}
        line={sub.status === 'FROZEN' && resumesOn ? `Resumes ${dateOf(resumesOn)}` : datesOf(sub)}
        status={statusOf(sub)}
        onClick={() => setMode('view')}
        menu={isLive(sub) ? (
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
      {err && !mode && <li><p role="alert" className="text-base text-[var(--danger)]">{actionError(err, "That didn't work. Try again.")}</p></li>}
      <SubSheets sub={sub} resumesOn={resumesOn} mode={mode} onClose={() => setMode(null)} cancel={cancel} />
    </>
  )
}

/** The memberships the plan card does not show: earlier and coming ones, and a way to add one. `canSell` is the plan
 *  card's rule: while it offers "Sell a plan" to someone with none, nothing is added here. */
export function MembershipPanel({ memberId, canSell }: { memberId: string; canSell: boolean }) {
  const subs = useMemberSubscriptions(memberId)
  const frozenIds = (subs.data ?? []).filter((s) => s.status === 'FROZEN').map((s) => s.id)
  const freezes = useOpenFreezes(frozenIds)
  const add = () => openNewBill(memberId)

  if (subs.isPending) return <RowGroup title="Other memberships" loading skeletonRows={2} />
  if (subs.isLoadingError) return <p role="alert" className="flex flex-wrap items-center gap-3 text-base">Couldn&apos;t load memberships. <button type="button" onClick={() => subs.refetch()} className={btnCls('secondary', 'md')}>Try again</button></p>

  const shown = cardSub(subs.data)
  const others = subs.data.filter((s) => s.id !== shown?.id)
  if (others.length === 0) {
    return !shown && canSell ? null : <button type="button" onClick={add} className={btnCls('secondary', 'lg', 'w-full')}><Plus size={20} weight="bold" aria-hidden="true" />Add membership</button>
  }
  return (
    <RowGroup title="Other memberships" action={{ label: 'Sell or renew a membership', Icon: Plus, onClick: add }}>
      {others.map((s) => (
        <SubRow key={s.id} sub={s} resumesOn={freezes.data?.get(s.id)?.scheduled_resume_on} />
      ))}
    </RowGroup>
  )
}
