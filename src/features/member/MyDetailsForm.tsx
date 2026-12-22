import { CalendarCheck, ChartLineUp, Fire, Flag, Medal, PencilSimple, Scales, ShareNetwork } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { RowTag } from '@/components/shared/ListCard'
import { RowLink } from '@/components/shared/RowLink'
import { TILE_LOADING, TONE } from '@/components/shared/StatTile'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { UnderlineTabs } from '@/components/shared/UnderlineTabs'
import { FactRow } from '@/components/shared/ProfileHero'
import { Sheet } from '@/components/shared/Sheet'
import { Field, primaryBtn, buttonRow } from '@/components/shared/Field'
import { formatDate } from '@/lib/format'
import { supabase } from '@/lib/supabase/client'
import { todayIst } from '../owner/ist'
import { GENDER_LABEL, GenderAddressFields } from '../staff/GenderAddressFields'
import { MemberPhoto } from '../staff/MemberDetailsPanel'
import { actionError } from '../staff/staff-api'
import { pickCurrent, useMyAttendance, useMySubscriptions, useUserId } from './api'
import { daysBetween, todayIST } from './dates'
import { canShareImage, useMemberCard } from './card/useMemberCard'
import { IconStrip, type StripItem } from './IconStrip'
import { useMyTarget } from '../nutrition/nutrition-api'
import { useMeasurements } from '../progress/progress-api'
import { canvasPng, shareOrDownload } from '@/lib/share'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

const STATUS_LABEL: Record<string, string> = { ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', PENDING_PAYMENT: 'Awaiting payment', EXPIRED: 'Expired', CANCELLED: 'Cancelled' }

/** Start weight (first logged), goal weight and daily calories. A figure with no data gets no tile. */
function useBodyFigures(userId: string) {
  const readings = useMeasurements(userId)
  const target = useMyTarget(userId)
  const goal = useQuery({
    queryKey: ['member', userId, 'goal-weight'],
    queryFn: async () => {
      const { data, error } = await supabase.from('member_health_profiles').select('target_weight_kg').eq('user_id', userId).maybeSingle()
      if (error) throw error
      return data?.target_weight_kg ?? null
    },
  })
  const start = readings.data?.find((r) => r.weight_kg != null)?.weight_kg
  const kcal = target.data?.target?.kcal
  const items: StripItem[] = [
    ...(start != null ? [{ label: 'Start kg', value: String(Number(start)), Icon: Scales }] : []),
    ...(goal.data != null ? [{ label: 'Goal kg', value: String(Number(goal.data)), Icon: Flag }] : []),
    ...(kcal ? [{ label: 'Daily kcal', value: String(kcal), Icon: Fire }] : []),
  ]
  return { loading: readings.isPending || target.isPending || goal.isPending, items }
}

/** Shares the member card picture. Absent where the device cannot share a file. */
function ShareCardButton() {
  const card = useMemberCard()
  const [busy, setBusy] = useState(false)
  const [canShare] = useState(canShareImage)
  if (!canShare) return null
  const share = async () => {
    if (!card.draw) return
    setBusy(true)
    try {
      const canvas = document.createElement('canvas')
      card.draw(canvas)
      await shareOrDownload(await canvasPng(canvas), 'member-card.png', { title: 'Member card' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" aria-label="Share my member card" title="Share my member card" disabled={busy || !card.ready} onClick={share} className={btn('secondary', 'icon')}>
      {busy ? <Spinner /> : <ShareNetwork size={22} weight="bold" aria-hidden="true" />}
    </button>
  )
}

/** The member's identity card: photo (set at the front desk), name and email, then phone and birthday. The birthday is saved through
 *  set_my_details (profiles has no direct update); name, email and phone are changed at the front desk. */
export function MyDetailsForm({ name, email, phone, health, account }: { name: string | null; email: string | null; phone: string | null; health: ReactNode; account: ReactNode }) {
  const [tab, setTab] = useState<'details' | 'health' | 'account'>('details')
  const attendance = useMyAttendance()
  const month = todayIST().slice(0, 7)
  const monthVisits = (attendance.data ?? []).filter((v) => new Date(new Date(v.check_in).getTime() + 19_800_000).toISOString().slice(0, 7) === month).length
  const userId = useUserId()
  const figures = useBodyFigures(userId)
  const qc = useQueryClient()
  const mine = useQuery({
    queryKey: ['member', userId, 'details'],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('date_of_birth, avatar_path, gender, address').eq('id', userId!).maybeSingle()
      if (error) throw error
      return data
    },
  })
  const save = useMutation({
    mutationFn: async (dob: string) => {
      const { error } = await supabase.rpc('set_my_details', { p_date_of_birth: (dob || null) as string, p_avatar_path: (mine.data?.avatar_path ?? null) as string })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['member', userId, 'details'] }),
  })
  const saveCard = useMutation({
    mutationFn: async (v: { gender: string; address: string }) => {
      const { error } = await supabase.rpc('set_my_gender_address', { p_gender: v.gender, p_address: v.address })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['member', userId, 'details'] }),
  })
  const [editingCard, setEditingCard] = useState(false)
  const [gender, setGender] = useState('')
  const [address, setAddress] = useState('')
  const [editingDob, setEditingDob] = useState(false)
  const [dob, setDob] = useState('')
  const currentDob = mine.data?.date_of_birth ?? ''


  const subs = useMySubscriptions()
  const sub = pickCurrent(subs.data ?? [])
  const daysLeft = sub?.status === 'ACTIVE' ? daysBetween(todayIST(), sub.end_date) + 1 : null
  const status = !sub ? null : sub.status === 'ACTIVE' && daysLeft != null && daysLeft <= 0 ? 'Expired' : STATUS_LABEL[sub.status] ?? sub.status
  const openBirthday = () => { setDob(currentDob); save.reset(); setEditingDob(true) }
  const openCard = () => { setGender(mine.data?.gender ?? ''); setAddress(mine.data?.address ?? ''); saveCard.reset(); setEditingCard(true) }

  if (!mine.data && !mine.isError) return <SkeletonCard className="h-56 rounded-[var(--radius-lg)]" label="Loading your profile" />
  return (
    <>
      {/* Header: photo, name and two icon buttons; body figures; the plan's validity; then the pages about me. */}
      <section aria-label="Profile">
        <div className="flex items-center gap-3">
          <span className="shrink-0 rounded-full border-[3px] border-accent p-1"><MemberPhoto path={mine.data?.avatar_path} size="size-16" /></span>
          <h1 className="min-w-0 flex-1 break-words text-2xl font-black leading-8">{name ?? 'Your name'}</h1>
          <div className="flex shrink-0 gap-2">
            <button type="button" aria-label="Edit details" title="Edit details" onClick={openCard} className={btn('secondary', 'icon')}>
              <PencilSimple size={22} weight="bold" aria-hidden="true" />
            </button>
            <ShareCardButton />
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2">
          {figures.loading ? <SkeletonCard className="h-32 rounded-[var(--radius-lg)]" label="Loading your figures" />
            : figures.items.length > 0 && <IconStrip columns="grid-cols-3" items={figures.items} />}

          <Link to="/member/membership" aria-busy={subs.isPending || undefined} className={`flex min-h-24 flex-col justify-between gap-2 rounded-[var(--radius-lg)] p-4 ${subs.isPending ? `${TILE_LOADING} ${TONE.refBlue}` : TONE.refBlue}`}>
            {subs.isPending ? null : subs.isError ? (
              <p role="alert" className="text-base font-semibold">Couldn’t load your plan. Try again in a moment.</p>
            ) : sub ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 break-words text-lg font-extrabold leading-6">{sub.plan_name_snapshot}</p>
                  <RowTag tone={status === 'Active' ? 'good' : 'warn'}>{status}</RowTag>
                </div>
                {sub.end_date && <p className="text-base leading-6">{daysLeft != null && daysLeft > 0 ? `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left · ` : ''}Ends {formatDate(`${sub.end_date}T00:00:00+05:30`)}</p>}
              </>
            ) : <p className="text-base font-semibold">No plan yet. Ask at the front desk.</p>}
          </Link>
        </div>

        <ul className="mt-6 flex flex-col gap-2">
          <li><RowLink to="/member/progress" label="Progress" hint="Weight and measurements" Icon={ChartLineUp} /></li>
          <li><RowLink to="/member/attendance" label="Attendance" hint={attendance.isPending ? 'Your visits' : `${monthVisits} ${monthVisits === 1 ? 'visit' : 'visits'} this month`} Icon={CalendarCheck} /></li>
          <li><RowLink to="/member/records" label="Personal records" hint="Your best lifts" Icon={Medal} /></li>
        </ul>
      </section>

      <UnderlineTabs className="mt-6" label="Profile sections" value={tab} onChange={setTab} tabs={[{ id: 'details', label: 'Details' }, { id: 'health', label: 'Health' }, { id: 'account', label: 'Account' }]} />
      <div className="mt-4" role="tabpanel">
        {tab === 'details' && (
          <div className="flex flex-col gap-2 rounded-[var(--radius-lg)] border bg-card p-4">
            {mine.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t load your details. Try again in a moment.</p>}
            <FactRow label="Phone">{phone ?? 'Not set'}</FactRow>
            <FactRow label="Email">{email ?? 'Not set'}</FactRow>
            <FactRow label="Birthday" onClick={openBirthday}>
              {currentDob ? formatDate(`${currentDob}T00:00:00+05:30`) : 'Add birthday'}
              <PencilSimple size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            </FactRow>
            <FactRow label="Gender" onClick={openCard}>
              {mine.data?.gender ? GENDER_LABEL[mine.data.gender] : 'Add gender'}
              <PencilSimple size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            </FactRow>
            <FactRow label="Address" onClick={openCard}>
              {mine.data?.address || 'Add address'}
              <PencilSimple size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            </FactRow>
          </div>
        )}
        {tab === 'health' && health}
        {tab === 'account' && account}
      </div>

      <Sheet open={editingCard} onClose={() => setEditingCard(false)} title="Gender and address">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            saveCard.mutate({ gender, address }, { onSuccess: () => setEditingCard(false) })
          }}
        >
          <GenderAddressFields gender={gender} address={address} onGender={setGender} onAddress={setAddress} />
          <div className={buttonRow}>
            <button type="submit" disabled={saveCard.isPending} className={primaryBtn}>{saveCard.isPending ? <><Spinner />Saving…</> : 'Save details'}</button>
            <button type="button" onClick={() => setEditingCard(false)} className={btn('secondary', 'lg')}>Cancel</button>
          </div>
          {saveCard.isError && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(saveCard.error, 'Couldn’t save. Try again.')}</p>}
        </form>
      </Sheet>

      <Sheet open={editingDob} onClose={() => setEditingDob(false)} title="Birthday">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate(dob, { onSuccess: () => setEditingDob(false) })
          }}
        >
          <Field label="Date of birth" name="my-dob" type="date" max={todayIst()} value={dob} onChange={(e) => setDob(e.target.value)} autoFocus />
          <div className={buttonRow}>
            <button type="submit" disabled={save.isPending || dob === currentDob} className={primaryBtn}>{save.isPending ? <><Spinner />Saving…</> : 'Save birthday'}</button>
            <button type="button" onClick={() => setEditingDob(false)} className={btn('secondary', 'lg')}>Cancel</button>
          </div>
          {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(save.error, 'Couldn’t save. Try again.')}</p>}
        </form>
      </Sheet>
    </>
  )
}
