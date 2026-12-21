import { CalendarCheck, CreditCard, IdentificationCard, PencilSimple } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { RowTag, StatStrip } from '@/components/shared/ListCard'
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
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

const STATUS_LABEL: Record<string, string> = { ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', PENDING_PAYMENT: 'Awaiting payment', EXPIRED: 'Expired', CANCELLED: 'Cancelled' }

/** The member's identity card: photo (set at the front desk), name and email, then phone and birthday. The birthday is saved through
 *  set_my_details (profiles has no direct update); name, email and phone are changed at the front desk. */
export function MyDetailsForm({ name, email, phone, health, account }: { name: string | null; email: string | null; phone: string | null; health: ReactNode; account: ReactNode }) {
  const [tab, setTab] = useState<'details' | 'plan' | 'health' | 'account'>('details')
  const attendance = useMyAttendance()
  const month = todayIST().slice(0, 7)
  const monthVisits = (attendance.data ?? []).filter((v) => new Date(new Date(v.check_in).getTime() + 19_800_000).toISOString().slice(0, 7) === month).length
  const userId = useUserId()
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
      {/* Header: photo and name with the contact lines under them, two figure tiles, the plan, then two buttons and the tabs. */}
      <section aria-label="Profile">
        <div className="flex items-center gap-4">
          <span className="shrink-0 rounded-full border-[3px] border-accent p-1"><MemberPhoto path={mine.data?.avatar_path} size="size-20" /></span>
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-2xl font-black leading-8">{name ?? 'Your name'}</h1>
            <p className="break-all text-base leading-6 text-muted-foreground">{phone ?? 'No phone'}</p>
            {email && <p className="break-all text-base leading-6 text-muted-foreground">{email}</p>}
          </div>
        </div>

        <div className="mt-4">
          <StatStrip loading={subs.isPending || attendance.isPending} items={[
            { label: daysLeft === 1 ? 'Day left' : 'Days left', value: daysLeft != null && daysLeft > 0 ? String(daysLeft) : '–' },
            { label: 'Visits this month', value: String(monthVisits) },
          ]} />
        </div>

        <div aria-busy={subs.isPending || undefined} className={`flex min-h-24 flex-col justify-between gap-2 rounded-[var(--radius-lg)] p-4 ${subs.isPending ? `${TILE_LOADING} ${TONE.refBlue}` : TONE.refBlue}`}>
          {subs.isPending ? null : subs.isError ? (
            <p role="alert" className="text-base font-semibold">Couldn’t load your plan. Try again in a moment.</p>
          ) : sub ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 break-words text-lg font-extrabold leading-6">{sub.plan_name_snapshot}</p>
                <RowTag tone={status === 'Active' ? 'good' : 'warn'}>{status}</RowTag>
              </div>
              {sub.end_date && <p className="text-base leading-6">Ends {formatDate(`${sub.end_date}T00:00:00+05:30`)}</p>}
            </>
          ) : <p className="text-base font-semibold">No plan yet. Ask at the front desk.</p>}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <Link to="/member/card" className={btn('primary', 'lg')}>
            <IdentificationCard size={18} weight="bold" aria-hidden="true" />
            Show my card
          </Link>
          <button type="button" onClick={openCard} className={btn('secondary', 'lg')}>Edit details</button>
        </div>
      </section>

      <UnderlineTabs className="mt-6" label="Profile sections" value={tab} onChange={setTab} tabs={[{ id: 'details', label: 'Details' }, { id: 'plan', label: 'Plan' }, { id: 'health', label: 'Health' }, { id: 'account', label: 'Account' }]} />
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
        {tab === 'plan' && (
          <div className="grid grid-cols-2 gap-2">
            <Link to="/member/membership" className={`tile flex min-h-32 flex-col justify-between rounded-[var(--radius-lg)] p-4 ${TONE.refBlue}`}>
              <CreditCard size={24} aria-hidden="true" />
              <span className="text-lg font-extrabold leading-tight">Plan and payments</span>
            </Link>
            <Link to="/member/attendance" className={`tile flex min-h-32 flex-col justify-between rounded-[var(--radius-lg)] p-4 ${TONE.refPink}`}>
              <CalendarCheck size={24} aria-hidden="true" />
              <span className="text-lg font-extrabold leading-tight">Your visits</span>
            </Link>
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
