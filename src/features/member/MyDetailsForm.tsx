import { IdentificationCard, PencilSimple } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { RowTag } from '@/components/shared/ListCard'
import { FactRow, ProfileGroup, ProfileHero } from '@/components/shared/ProfileHero'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { Sheet } from '@/components/shared/Sheet'
import { Field, primaryBtn, buttonRow } from '@/components/shared/Field'
import { formatDate } from '@/lib/format'
import { supabase } from '@/lib/supabase/client'
import { todayIst } from '../owner/ist'
import { GENDER_LABEL, GenderAddressFields } from '../staff/GenderAddressFields'
import { MemberPhoto } from '../staff/MemberDetailsPanel'
import { actionError } from '../staff/staff-api'
import { pickCurrent, useMySubscriptions, useUserId } from './api'
import { daysBetween, todayIST } from './dates'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

const STATUS_LABEL: Record<string, string> = { ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', PENDING_PAYMENT: 'Awaiting payment', EXPIRED: 'Expired', CANCELLED: 'Cancelled' }

/** The member's identity card: photo (set at the front desk), name and email, then phone and birthday. The birthday is saved through
 *  set_my_details (profiles has no direct update); name, email and phone are changed at the front desk. */
export function MyDetailsForm({ name, email, phone }: { name: string | null; email: string | null; phone: string | null }) {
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

  if (!mine.data && !mine.isError) return null
  return (
    <>
      <ProfileHero
        photo={<MemberPhoto path={mine.data?.avatar_path} />}
        name={name ?? 'Your name'}
        tag={status ? <RowTag tone={status === 'Active' ? 'good' : status === 'Expired' || status === 'Cancelled' ? 'bad' : status === 'Frozen' || status === 'Starts soon' ? 'info' : 'warn'}>{status}</RowTag> : undefined}
        plan={sub?.plan_name_snapshot}
        days={daysLeft}
        word={status ?? 'No plan yet'}
        menu={
          <RowMenu label="Profile actions">
            {(close) => (
              <>
                <MenuItem onClick={() => { close(); openBirthday() }}>Edit birthday</MenuItem>
                <MenuItem onClick={() => { close(); openCard() }}>Edit gender and address</MenuItem>
              </>
            )}
          </RowMenu>
        }
      >
        <Link to="/member/card" className={btn('primary', 'lg')}>
          <IdentificationCard size={18} weight="bold" aria-hidden="true" />
          Show my card
        </Link>
      </ProfileHero>

      <ProfileGroup title="Contact">
        <FactRow label="Phone">{phone ?? 'Not set'}</FactRow>
        <FactRow label="Email">{email ?? 'Not set'}</FactRow>
        <FactRow label="Birthday" onClick={openBirthday}>
          {currentDob ? formatDate(`${currentDob}T00:00:00+05:30`) : 'Add birthday'}
          <PencilSimple size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        </FactRow>
        <FactRow label="Gender" onClick={openCard}>{mine.data?.gender ? GENDER_LABEL[mine.data.gender] : 'Add gender'}</FactRow>
        <FactRow label="Address" onClick={openCard}>{mine.data?.address || 'Add address'}</FactRow>
      </ProfileGroup>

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
