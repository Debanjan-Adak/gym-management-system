import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { buttonRow, Field, primaryBtn } from '@/components/shared/Field'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { touchFirst } from '@/lib/focusField'
import { supabase } from '@/lib/supabase/client'
import { todayIst } from '../owner/ist'
import { actionError } from '../staff/staff-api'

/** What the member's own details page shows and the birthday needs. */
export function useMyDetails(userId: string | undefined) {
  return useQuery({
    queryKey: ['member', userId, 'details'],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('date_of_birth, avatar_path, gender, address').eq('id', userId!).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

type Props = { userId: string; onDone: () => void; onCancel: () => void; cancel?: string }

export function BirthdayForm(props: Props) {
  const mine = useMyDetails(props.userId)
  // The photo's path is sent back with the birthday, so nothing is saved before it is known.
  if (mine.isLoadingError) return <p role="alert" className="text-base">Couldn’t load. Try again.</p>
  if (!mine.data) return <Spinner />
  return <Fields {...props} current={mine.data.date_of_birth ?? ''} avatarPath={mine.data.avatar_path} />
}

function Fields({ userId, onDone, onCancel, cancel = 'Cancel', current, avatarPath }: Props & { current: string; avatarPath: string | null }) {
  const qc = useQueryClient()
  const [dob, setDob] = useState(current)
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('set_my_details', { p_date_of_birth: (dob || null) as string, p_avatar_path: avatarPath as string })
      if (error) throw error
    },
    // The calorie goal is worked out from the age.
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ['member', userId, 'details'] }), qc.invalidateQueries({ queryKey: ['nutrition', 'target'] })]),
  })
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        // Not mutate()'s callback: that is dropped when what asked for the birthday leaves the page.
        save.mutateAsync().then(onDone, () => {})
      }}
    >
      <Field label="Date of birth" name="my-dob" type="date" max={todayIst()} value={dob} onChange={(e) => setDob(e.target.value)} autoFocus={!touchFirst()} />
      <div className={buttonRow}>
        <button type="submit" disabled={save.isPending || dob === current} className={primaryBtn}>{save.isPending ? <><Spinner />Saving…</> : 'Save birthday'}</button>
        <button type="button" onClick={onCancel} className={btn('secondary', 'lg')}>{cancel}</button>
      </div>
      {save.isError && <p role="alert" className="text-base text-[var(--danger)]">{actionError(save.error, 'Couldn’t save. Try again.')}</p>}
    </form>
  )
}

/** The birthday, opened where the member is. */
export function BirthdayWindow({ userId, onClose }: { userId: string; onClose: () => void }) {
  return <Sheet open onClose={onClose} title="Birthday"><BirthdayForm userId={userId} onDone={onClose} onCancel={onClose} /></Sheet>
}
