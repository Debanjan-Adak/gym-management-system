import { useQuery } from '@tanstack/react-query'
import { Spinner } from '@/components/shared/Spinner'
import { callFunction } from '@/lib/supabase/functions'
import { TempPassword } from '../staff/TempPassword'

type Trainer = { user_id: string; full_name: string | null }
type Reply = { success?: boolean; trainers?: Trainer[]; error?: string }

/** Front desk runs accounts, trainers included. The list comes from the staff-set-password function,
 *  which checks the caller's role, because the desk has no other way to see staff. */
export function TrainerPasswords() {
  const q = useQuery({
    queryKey: ['trainer-logins'],
    queryFn: async () => {
      const { data } = await callFunction<Reply>('staff-set-password', { body: { list: 'trainers' }, asUser: true })
      if (!data.success) throw new Error(data.error ?? 'Couldn’t load trainers')
      return data.trainers ?? []
    },
  })

  return (
    <section className="mb-6">
      <h2 className="mb-2 text-lg font-extrabold">Trainer passwords</h2>
      {q.isPending && <p className="flex items-center gap-2 text-base"><Spinner />Loading trainers…</p>}
      {q.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t load trainers. Try again in a moment.</p>}
      {q.data?.length === 0 && <p className="text-base">No trainers yet.</p>}
      <ul className="flex flex-col gap-4">
        {q.data?.map((t) => (
          <li key={t.user_id} className="flex flex-col gap-2 rounded-[var(--radius-lg)] bg-[var(--surface-2)] p-4">
            <p className="text-base font-bold">{t.full_name ?? 'Trainer'}</p>
            <TempPassword userId={t.user_id} name={t.full_name} />
          </li>
        ))}
      </ul>
    </section>
  )
}
