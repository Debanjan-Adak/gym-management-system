import { PencilSimple } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Field, primaryBtn, buttonRow } from '@/components/shared/Field'
import { formatDate } from '@/lib/format'
import { supabase } from '@/lib/supabase/client'
import { todayIst } from '../owner/ist'
import { GENDER_LABEL, GenderAddressFields } from '../staff/GenderAddressFields'
import { MemberPhoto } from '../staff/MemberDetailsPanel'
import { actionError } from '../staff/staff-api'
import { useUserId } from './api'
import { Spinner } from '@/components/ui/spinner'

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


  if (!mine.data && !mine.isError) return null
  return (
    <section aria-label="Your details" className="rounded-[var(--radius-lg)] border bg-card p-4 lg:p-6">
      <div className="flex items-center gap-4">
        <MemberPhoto path={mine.data?.avatar_path} />
        <div className="min-w-0">
          <h2 className="break-words font-heading text-2xl font-black leading-tight">{name ?? 'Your name'}</h2>
          <p className="break-all text-sm text-muted-foreground">{email ?? 'No email'}</p>
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-x-4 border-t border-dashed pt-4">
        <div>
          <dt className="text-xs text-muted-foreground">Phone</dt>
          <dd className="mt-1 whitespace-nowrap font-semibold tabular-nums">{phone ?? 'Not set'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Birthday</dt>
          <dd className="mt-1">
            {/* Tap the birthday to change it, right here. */}
            <button
              type="button"
              onClick={() => { setDob(currentDob); save.reset(); setEditingDob(true) }}
              className="-mx-2 inline-flex items-center gap-2 rounded-md px-2 font-semibold underline decoration-dashed decoration-1 underline-offset-4 transition-colors duration-200 hover:bg-foreground/10"
            >
              {currentDob ? formatDate(`${currentDob}T00:00:00+05:30`) : 'Add birthday'}
              <PencilSimple size={14} aria-hidden="true" className="text-muted-foreground" />
            </button>
          </dd>
        </div>
        <div className="col-span-2 mt-3">
          <dt className="text-xs text-muted-foreground">Gender and address</dt>
          <dd className="mt-1">
            <button
              type="button"
              onClick={() => { setGender(mine.data?.gender ?? ''); setAddress(mine.data?.address ?? ''); saveCard.reset(); setEditingCard(true) }}
              className="-mx-2 inline-flex items-center gap-2 rounded-md px-2 text-left font-semibold underline decoration-dashed decoration-1 underline-offset-4 transition-colors duration-200 hover:bg-foreground/10"
            >
              {mine.data?.gender || mine.data?.address
                ? [mine.data.gender && GENDER_LABEL[mine.data.gender], mine.data.address].filter(Boolean).join(' · ')
                : 'Add gender and address'}
              <PencilSimple size={14} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            </button>
          </dd>
        </div>
      </dl>

      {editingCard && (
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            saveCard.mutate({ gender, address }, { onSuccess: () => setEditingCard(false) })
          }}
        >
          <GenderAddressFields gender={gender} address={address} onGender={setGender} onAddress={setAddress} />
          <div className={buttonRow}>
            <button type="submit" disabled={saveCard.isPending} className={primaryBtn}>{saveCard.isPending ? <><Spinner />Saving…</> : 'Save details'}</button>
            <button type="button" onClick={() => setEditingCard(false)} className="h-12 rounded-full border px-6 text-base font-medium hover:bg-foreground/10">Cancel</button>
          </div>
          {saveCard.isError && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(saveCard.error, 'Couldn’t save. Try again.')}</p>}
        </form>
      )}

      {editingDob && (
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate(dob, { onSuccess: () => setEditingDob(false) })
          }}
        >
          <Field label="Date of birth" name="my-dob" type="date" max={todayIst()} value={dob} onChange={(e) => setDob(e.target.value)} autoFocus />
          <div className={buttonRow}>
            <button type="submit" disabled={save.isPending || dob === currentDob} className={primaryBtn}>{save.isPending ? <><Spinner />Saving…</> : 'Save birthday'}</button>
            <button type="button" onClick={() => setEditingDob(false)} className="h-12 rounded-full border px-6 text-base font-medium hover:bg-foreground/10">Cancel</button>
          </div>
        </form>
      )}
      {save.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{actionError(save.error, 'Couldn’t save. Try again.')}</p>}
    </section>
  )
}
