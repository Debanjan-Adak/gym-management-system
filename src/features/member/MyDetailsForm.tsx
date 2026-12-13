import { Camera, PencilSimple } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Field, primaryBtn } from '@/components/shared/Field'
import { formatDate } from '@/lib/format'
import { deleteImage } from '@/lib/media'
import { supabase } from '@/lib/supabase/client'
import { todayIst } from '../owner/ist'
import { GENDER_LABEL, GenderAddressFields } from '../staff/GenderAddressFields'
import { MemberPhoto } from '../staff/MemberDetailsPanel'
import { uploadMemberPhoto } from '../staff/members-api'
import { actionError } from '../staff/staff-api'
import { useUserId } from './api'

/** The member's identity card: photo, name and email, then phone and birthday. Birthday and photo are saved through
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
    mutationFn: async ({ dob, file }: { dob: string; file: File | null }) => {
      const path = file ? await uploadMemberPhoto(userId!, file) : (mine.data?.avatar_path ?? null)
      const { error } = await supabase.rpc('set_my_details', { p_date_of_birth: (dob || null) as string, p_avatar_path: path as string })
      if (error) throw error
      if (file) await deleteImage(mine.data?.avatar_path) // the replaced photo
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
  const [photoError, setPhotoError] = useState<string | null>(null)
  const currentDob = mine.data?.date_of_birth ?? ''

  // Tap the photo: pick a file and it saves straight away (the birthday stays as it is).
  const pickPhoto = (file: File | undefined) => {
    if (!file) return
    setPhotoError(null)
    save.mutate({ dob: currentDob, file })
  }

  if (!mine.data && !mine.isError) return null
  return (
    <section aria-label="Your details" className="rounded-[var(--radius-lg)] border bg-card p-5 lg:p-6">
      <div className="flex items-center gap-4">
        <label className="group relative shrink-0 cursor-pointer rounded-full focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent)]" aria-label="Change photo">
          <MemberPhoto path={mine.data?.avatar_path} />
          <span className="absolute -bottom-0.5 -right-0.5 grid size-8 place-items-center rounded-full border-2 border-[var(--surface)] bg-foreground text-background transition-colors duration-200 group-hover:bg-accent group-hover:text-accent-foreground" aria-hidden="true">
            <Camera size={16} weight="bold" />
          </span>
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={save.isPending} onChange={(e) => pickPhoto(e.target.files?.[0])} />
        </label>
        <div className="min-w-0">
          <h2 className="break-words font-heading text-2xl font-black leading-tight">{name ?? 'Your name'}</h2>
          <p className="break-all text-sm text-muted-foreground">{email ?? 'No email'}</p>
        </div>
      </div>
      {save.isPending && !editingDob && <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">Saving photo…</p>}
      {photoError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{photoError}</p>}

      <dl className="mt-5 grid grid-cols-2 gap-x-4 border-t border-dashed pt-4">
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
              className="-mx-2 inline-flex items-center gap-1.5 rounded-md px-2 font-semibold underline decoration-dashed decoration-1 underline-offset-4 transition-colors duration-200 hover:bg-foreground/10"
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
              className="-mx-2 inline-flex items-center gap-1.5 rounded-md px-2 text-left font-semibold underline decoration-dashed decoration-1 underline-offset-4 transition-colors duration-200 hover:bg-foreground/10"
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
          <div className="flex gap-2">
            <button type="submit" disabled={saveCard.isPending} className={primaryBtn}>{saveCard.isPending ? 'Saving…' : 'Save'}</button>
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
            save.mutate({ dob, file: null }, { onSuccess: () => setEditingDob(false) })
          }}
        >
          <Field label="Date of birth" name="my-dob" type="date" max={todayIst()} value={dob} onChange={(e) => setDob(e.target.value)} autoFocus />
          <div className="flex gap-2">
            <button type="submit" disabled={save.isPending || dob === currentDob} className={primaryBtn}>{save.isPending ? 'Saving…' : 'Save'}</button>
            <button type="button" onClick={() => setEditingDob(false)} className="h-12 rounded-full border px-6 text-base font-medium hover:bg-foreground/10">Cancel</button>
          </div>
        </form>
      )}
      {save.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{actionError(save.error, 'Couldn’t save. Try again.')}</p>}
      <p className="mt-4 text-xs text-[var(--text-faint)]">Name, email and phone are changed at the front desk.</p>
    </section>
  )
}
