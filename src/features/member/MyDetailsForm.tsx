import { Camera } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Field, primaryBtn } from '@/components/shared/Field'
import { formatDate } from '@/lib/format'
import { supabase } from '@/lib/supabase/client'
import { todayIst } from '../owner/ist'
import { MemberPhoto } from '../staff/MemberDetailsPanel'
import { uploadMemberPhoto } from '../staff/members-api'
import { actionError } from '../staff/staff-api'
import { useUserId } from './api'

/** The member's own birthday and photo. Saved through set_my_details (profiles has no direct update). */
export function MyDetailsForm() {
  const userId = useUserId()
  const qc = useQueryClient()
  const mine = useQuery({
    queryKey: ['member', userId, 'details'],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('date_of_birth, avatar_path').eq('id', userId!).maybeSingle()
      if (error) throw error
      return data
    },
  })
  const save = useMutation({
    mutationFn: async ({ dob, file }: { dob: string; file: File | null }) => {
      const path = file ? await uploadMemberPhoto(userId!, file) : (mine.data?.avatar_path ?? null)
      const { error } = await supabase.rpc('set_my_details', { p_date_of_birth: (dob || null) as string, p_avatar_path: path as string })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['member', userId, 'details'] }),
  })
  const [editing, setEditing] = useState(false)
  const [dob, setDob] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const tooBig = !!file && file.size > 2 * 1024 * 1024

  if (!mine.data && !mine.isError) return null
  return (
    <section aria-label="Birthday and photo" className="mt-4 rounded-[var(--radius-lg)] border bg-card p-5">
      <div className="flex items-center gap-4">
        <MemberPhoto path={mine.data?.avatar_path} />
        <div>
          <p className="text-xs text-muted-foreground">Birthday</p>
          <p className="font-semibold">{mine.data?.date_of_birth ? formatDate(`${mine.data.date_of_birth}T00:00:00+05:30`) : 'Not set'}</p>
        </div>
      </div>
      {!editing ? (
        <button type="button" onClick={() => { setDob(mine.data?.date_of_birth ?? ''); setFile(null); save.reset(); setEditing(true) }} className="mt-4 h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">
          Change birthday or photo
        </button>
      ) : (
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!tooBig) save.mutate({ dob, file }, { onSuccess: () => setEditing(false) })
          }}
        >
          <Field label="Date of birth" name="my-dob" type="date" max={todayIst()} value={dob} onChange={(e) => setDob(e.target.value)} />
          <label className="inline-flex h-12 w-fit cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold hover:bg-foreground/10">
            <Camera size={18} aria-hidden="true" />
            {file ? file.name : 'Choose photo'}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          {tooBig && <p role="alert" className="text-sm text-[var(--danger)]">Photo must be under 2 MB</p>}
          {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(save.error, "Couldn't save. Try again.")}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={save.isPending || tooBig} className={primaryBtn}>{save.isPending ? 'Saving…' : 'Save'}</button>
            <button type="button" onClick={() => setEditing(false)} className="h-12 rounded-full border px-6 text-base font-medium">Cancel</button>
          </div>
        </form>
      )}
    </section>
  )
}
