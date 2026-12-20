import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Amount, CompactRow, ListCard } from '@/components/shared/ListCard'
import { AddAction } from '@/components/shared/ListToolbar'
import { OpensHere } from '@/components/shared/OpensHere'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { Select } from '@/components/shared/Select'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { supabase } from '@/lib/supabase/client'
import { actionError } from './staff-api'
import { buttonRow, Field } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

// Which trainer a member trains with. The front desk and the owner assign and end trainers here.

export function useStaffTrainers() {
  return useQuery({
    queryKey: ['staff', 'trainers'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_trainers')
      if (error) throw error
      return data
    },
  })
}

export function useMemberTrainers(memberId: string) {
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

const field = 'h-12 w-full rounded-full border border-[var(--border-strong)] bg-background px-4 text-base transition-[border-color,background-color] duration-[var(--dur-fast)] ease-[var(--ease-in-out)] hover:bg-foreground/5 focus:border-foreground'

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
  const [assigning, setAssigning] = useState(false)
  const [dropT, setDropT] = useState<{ id: string; name: string } | null>(null)

  const names = new Map((trainers.data ?? []).map((t) => [t.user_id, t.display_name]))
  const taken = new Set((links.data ?? []).map((l) => l.trainer_user_id))
  const free = (trainers.data ?? []).filter((t) => !taken.has(t.user_id))
  const feeN = fee.trim() === '' ? 0 : Number(fee)
  const feeOk = Number.isFinite(feeN) && feeN >= 0

  return (
    <div className="mb-4 flex flex-col gap-3">
      <ConfirmSheet open={!!dropT} title={`Remove ${dropT?.name ?? ''} as this member's trainer?`} confirmLabel="Remove trainer" danger pending={end.isPending} onConfirm={() => { if (dropT) end.mutate(dropT.id); setDropT(null) }} onClose={() => setDropT(null)} />
      {assigning && (
        <OpensHere title="Assign a trainer" onClose={() => setAssigning(false)}>
          <form
            className="flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (trainerId && feeOk) assign.mutate({ trainerId, fee: feeN }, { onSuccess: () => { setTrainerId(''); setFee(''); setAssigning(false) } })
            }}
          >
            {trainers.data && trainers.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">There are no trainer accounts yet.</p>
            ) : (
              <>
                <label className="flex flex-col gap-2 text-sm">
                  Trainer
                  <Select value={trainerId} onChange={(e) => setTrainerId(e.target.value)} className={field}>
                    <option value="">{free.length === 0 ? 'Every trainer is already assigned' : 'Choose a trainer'}</option>
                    {free.map((t) => (
                      <option key={t.user_id} value={t.user_id}>{t.display_name} · {t.active_clients} {t.active_clients === 1 ? 'client' : 'clients'}</option>
                    ))}
                  </Select>
                </label>
                <Field label="Monthly fee in rupees (optional)" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} />
                {!feeOk && <p role="alert" className="text-sm text-[var(--danger)]">Enter a fee of zero or more.</p>}
                {assign.isError && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(assign.error, "Couldn't assign the trainer. Try again.")}</p>}
                <div className={buttonRow}>
                  <button type="submit" disabled={!trainerId || !feeOk || assign.isPending} className={btn('primary', 'lg')}>
                    {assign.isPending ? <><Spinner />Assigning…</> : 'Assign trainer'}
                  </button>
                  <button type="button" onClick={() => setAssigning(false)} className={btn('secondary', 'lg')}>Cancel</button>
                </div>
              </>
            )}
          </form>
        </OpensHere>
      )}
      <ListCard
        title="Trainer"
        actions={!assigning && <AddAction label="Assign a trainer" text="Assign" onClick={() => setAssigning(true)} />}
        empty={links.data && links.data.length === 0 ? 'No trainer assigned' : undefined}
      >
        {(links.data ?? []).map((l) => {
          const nm = names.get(l.trainer_user_id) ?? 'Trainer'
          const hasFee = Number(l.monthly_fee) > 0
          return (
            <CompactRow
              key={l.id}
              title={nm}
              meta={`Since ${shortDate(l.started_on)}${hasFee ? '' : ' · no training fee'}`}
              value={
                <span className="flex items-center gap-1">
                  {hasFee && <Amount value={formatINR(Number(l.monthly_fee))} suffix="/mo" />}
                  <RowMenu label={`Actions for ${nm}`}>
                    {(close) => (
                      <MenuItem danger disabled={end.isPending} onClick={() => { close(); setDropT({ id: l.id, name: nm }) }}>Remove trainer</MenuItem>
                    )}
                  </RowMenu>
                </span>
              }
              below={end.isError ? <p role="alert" className="text-sm text-[var(--danger)]">{actionError(end.error, "That didn't work. Try again.")}</p> : undefined}
            />
          )
        })}
      </ListCard>
    </div>
  )
}
