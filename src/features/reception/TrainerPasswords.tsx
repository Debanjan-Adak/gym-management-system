import { useQuery } from '@tanstack/react-query'
import { RowGroup } from '@/components/kit'
import { Avatar } from '@/components/shared/ListCard'
import { callFunction } from '@/lib/supabase/functions'
import { TempPassword } from '../staff/TempPassword'

type Trainer = { user_id: string; full_name: string | null }
type Reply = { success?: boolean; trainers?: Trainer[]; error?: string }

/** Front desk runs accounts, trainers included. The list comes from the staff-set-password function,
 *  which checks the caller's role, because the desk has no other way to see staff. */
export function TrainerPasswords({ className }: { className?: string }) {
  const q = useQuery({
    queryKey: ['trainer-logins'],
    queryFn: async () => {
      const { data } = await callFunction<Reply>('staff-set-password', { body: { list: 'trainers' }, asUser: true })
      if (!data.success) throw new Error(data.error ?? 'Couldn’t load trainers')
      return data.trainers ?? []
    },
  })

  return (
    <RowGroup title="Trainer passwords" count={q.data?.length} loading={q.isPending} empty={q.isError ? 'Couldn’t load trainers. Try again.' : 'No trainers yet.'} className={`lg:[&>ul]:grid lg:[&>ul]:grid-cols-3 lg:[&>ul]:gap-4 ${className ?? ''}`}>
      {q.data?.map((t) => (
        <li key={t.user_id} className="flex flex-col gap-2 py-2">
          <p className="flex items-center gap-3 text-base font-bold"><Avatar name={t.full_name} />{t.full_name ?? 'Trainer'}</p>
          <TempPassword userId={t.user_id} name={t.full_name} />
        </li>
      ))}
    </RowGroup>
  )
}
