import { PersonSimpleRun } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { Select } from '@/components/shared/Select'
import { formatDate } from '@/lib/format'
import { supabase } from '@/lib/supabase/client'
import { actionError } from './staff-api'

// Which trainer a member trains with. The front desk and the owner assign and end trainers here.

function useStaffTrainers() {
  return useQuery({
    queryKey: ['staff', 'trainers'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_trainers')
      if (error) throw error
      return data
    },
  })
}

function useMemberTrainers(memberId: string) {
  return useQuery({
    queryKey: ['staff', 'member-trainers', memberId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('trainer_clients')
        .select('id, trainer_user_id, started_on, monthly_fee')
        .eq('member_user_id', memberId)
        .eq('status', 'ACTIVE')
        .order('started_on', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

function useRefresh() {
  const qc = useQueryClient()
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['staff'] }), qc.invalidateQueries({ queryKey: ['owner'] })])
}

const field = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-4 text-base transition-[border-color,background-color] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-foreground/5 focus:border-foreground'

export function TrainerPanel({ memberId }: { memberId: string }) {
  const trainers = useStaffTrainers()
  const links = useMemberTrainers(memberId)
  const refresh = useRefresh()
  const assign = useMutation({
    mutationFn: async ({ trainerId, fee }: { trainerId: string; fee: number }) => {
      const { error } = await supabase.rpc('staff_assign_trainer', { p_member_id: memberId, p_trainer_id: trainerId, p_monthly_fee: fee })
      if (error) throw error
    },
    onSuccess: refresh,
  })
  const end = useMutation({
    mutationFn: async (linkId: string) => {
      const { error } = await supabase.rpc('staff_end_trainer', { p_link_id: linkId })
      if (error) throw error
    },
    onSuccess: refresh,
  })
  const [trainerId, setTrainerId] = useState('')
  const [fee, setFee] = useState('')
  const [confirming, setConfirming] = useState<string | null>(null)

  const names = new Map((trainers.data ?? []).map((t) => [t.user_id, t.display_name]))
  const taken = new Set((links.data ?? []).map((l) => l.trainer_user_id))
  const free = (trainers.data ?? []).filter((t) => !taken.has(t.user_id))
  const feeN = fee.trim() === '' ? 0 : Number(fee)
  const feeOk = Number.isFinite(feeN) && feeN >= 0

  return (
    <>
      <div className="mb-4">
        <ListCard title="Trainer" empty={links.data && links.data.length === 0 ? 'No trainer assigned' : undefined}>
          {(links.data ?? []).map((l) => (
            <ListItem
              key={l.id}
              avatar={<Avatar name={names.get(l.trainer_user_id)}><PersonSimpleRun size={22} /></Avatar>}
              who={names.get(l.trainer_user_id) ?? 'Trainer'}
              action="since"
              target={formatDate(`${l.started_on}T00:00:00+05:30`)}
              date={Number(l.monthly_fee) > 0 ? `Fee ${Number(l.monthly_fee)} a month` : 'No personal-training fee set'}
            >
              {confirming === l.id ? (
                <div className="flex gap-2">
                  <button type="button" disabled={end.isPending} onClick={() => end.mutate(l.id, { onSuccess: () => setConfirming(null) })} className="h-10 rounded-full bg-[var(--danger)] px-4 text-sm font-semibold text-black disabled:opacity-50">Remove trainer</button>
                  <button type="button" onClick={() => setConfirming(null)} className="h-10 rounded-full border px-4 text-sm font-medium">Keep</button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirming(l.id)} className="h-10 w-fit rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">End</button>
              )}
              {end.isError && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(end.error, "That didn't work. Try again.")}</p>}
            </ListItem>
          ))}
        </ListCard>
      </div>

      <form
        className="mb-4 flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (trainerId && feeOk) assign.mutate({ trainerId, fee: feeN }, { onSuccess: () => { setTrainerId(''); setFee('') } })
        }}
      >
        <h2 className="text-lg font-extrabold leading-none">Assign a trainer</h2>
        {trainers.data && trainers.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">There are no trainer accounts yet.</p>
        ) : (
          <>
            <Select aria-label="Trainer" value={trainerId} onChange={(e) => setTrainerId(e.target.value)} className={field}>
              <option value="">{free.length === 0 ? 'Every trainer is already assigned' : 'Choose a trainer'}</option>
              {free.map((t) => (
                <option key={t.user_id} value={t.user_id}>{t.display_name} · {t.active_clients} {t.active_clients === 1 ? 'client' : 'clients'}</option>
              ))}
            </Select>
            <input aria-label="Monthly personal-training fee in rupees" placeholder="Monthly fee (INR, optional)" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} className={field} />
            {!feeOk && <p role="alert" className="text-sm text-[var(--danger)]">Enter a fee of zero or more.</p>}
            {assign.isError && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(assign.error, "Couldn't assign the trainer. Try again.")}</p>}
            <button type="submit" disabled={!trainerId || !feeOk || assign.isPending} className="h-12 rounded-full bg-accent px-6 text-base font-semibold text-accent-foreground disabled:opacity-50">
              {assign.isPending ? 'Assigning…' : 'Assign trainer'}
            </button>
          </>
        )}
      </form>
    </>
  )
}
