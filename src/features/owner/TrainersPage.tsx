import { useState } from 'react'
import { Dropdown } from '@/components/shared/Dropdown'
import { ListCard, ListRow, RowHead } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatINR } from '@/lib/format'
import { useDirectory, useMembers, useTrainerStats } from './api'
import { useAssignClient, useEndClient, useSetClientFee, useSetTrainerMargin, useTrainerClients } from './people-api'
import { Select } from '@/components/shared/Select'

type Trainer = NonNullable<ReturnType<typeof useTrainerStats>['data']>[number]

const PERIODS = [
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last year' },
] as const
const input = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-3 text-base'
const btn = 'h-12 rounded-full px-5 text-sm font-semibold disabled:opacity-50'

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-secondary px-2 py-3 text-center">
      <p className={`font-dot leading-none ${value.length > 7 ? 'text-xl' : 'text-3xl'}`}>{value}</p>
      <p className="mt-1.5 text-[11px] text-muted-foreground">{label}</p>
    </div>
  )
}

function MarginForm({ trainer }: { trainer: Trainer }) {
  const save = useSetTrainerMargin()
  const [value, setValue] = useState(String(trainer.margin_percent))
  const percent = Number(value)
  const valid = value.trim() !== '' && Number.isFinite(percent) && percent >= 0 && percent <= 100
  return (
    <form
      className="mt-4 flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate({ trainerId: trainer.trainer_user_id, percent })
      }}
    >
      <div className="flex-1">
        <label htmlFor={`m-${trainer.trainer_user_id}`} className="mb-1 block text-sm text-muted-foreground">Your cut of personal-training fees (%)</label>
        <input id={`m-${trainer.trainer_user_id}`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className={input} />
      </div>
      <button type="submit" disabled={!valid || save.isPending} className={`${btn} bg-accent text-accent-foreground`}>{save.isPending ? 'Saving…' : 'Save'}</button>
    </form>
  )
}

function FeeEditor({ linkId, fee }: { linkId: string; fee: number }) {
  const save = useSetClientFee()
  const [value, setValue] = useState(String(fee))
  const n = Number(value)
  const valid = value.trim() !== '' && Number.isFinite(n) && n >= 0
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate({ linkId, fee: n })
      }}
    >
      <label className="sr-only" htmlFor={`f-${linkId}`}>Monthly fee in rupees</label>
      <input id={`f-${linkId}`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className="h-10 w-24 rounded-md border border-[var(--border-strong)] bg-background px-2 font-dot text-lg" />
      <button type="submit" disabled={!valid || n === fee || save.isPending} className="h-10 rounded-full border px-4 text-sm font-medium disabled:opacity-40">Save</button>
    </form>
  )
}

function Clients({ trainerId }: { trainerId: string }) {
  const links = useTrainerClients()
  const directory = useDirectory()
  const members = useMembers()
  const assign = useAssignClient()
  const end = useEndClient()
  const [memberId, setMemberId] = useState('')
  const [fee, setFee] = useState('')

  const name = (id: string) => directory.data?.get(id)?.full_name ?? directory.data?.get(id)?.email ?? 'Member'
  const mine = (links.data ?? []).filter((l) => l.trainer_user_id === trainerId)
  const taken = new Set((links.data ?? []).map((l) => l.member_user_id))
  const options = (members.data ?? []).filter((m) => !taken.has(m.user_id))
  const feeN = Number(fee)
  const canAdd = !!memberId && fee.trim() !== '' && Number.isFinite(feeN) && feeN >= 0

  return (
    <div className="mt-5">
      <h3 className="mb-2 text-base font-extrabold">Clients</h3>
      {mine.length === 0 ? (
        <p className="text-sm text-muted-foreground">No clients yet</p>
      ) : (
        <ListCard className="bg-transparent">
          {mine.map((l) => (
            <ListRow key={l.id}>
              <RowHead title={name(l.member_user_id)} sub={`Since ${l.started_on}`} />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <FeeEditor linkId={l.id} fee={Number(l.monthly_fee)} />
                <button type="button" disabled={end.isPending} onClick={() => end.mutate(l.id)} className="h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">End</button>
              </div>
            </ListRow>
          ))}
        </ListCard>
      )}

      <form
        className="mt-4 flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (canAdd) assign.mutate({ trainerId, memberId, fee: feeN }, { onSuccess: () => { setMemberId(''); setFee('') } })
        }}
      >
        <label htmlFor={`a-${trainerId}`} className="text-sm text-muted-foreground">Add a client</label>
        <Select id={`a-${trainerId}`} value={memberId} onChange={(e) => setMemberId(e.target.value)} className={input}>
          <option value="">Choose a member</option>
          {options.map((m) => (
            <option key={m.user_id} value={m.user_id}>{name(m.user_id)}</option>
          ))}
        </Select>
        <input aria-label="Monthly personal-training fee in rupees" placeholder="Monthly fee (INR)" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} className={input} />
        {assign.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't add the client. Try again.</p>}
        <button type="submit" disabled={!canAdd || assign.isPending} className={`${btn} border`}>{assign.isPending ? 'Adding…' : 'Add client'}</button>
      </form>
    </div>
  )
}

function TrainerCard({ t }: { t: Trainer }) {
  return (
    <section className="rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xl font-bold">{t.display_name}</h2>
        <span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">{t.margin_percent}% cut</span>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 lg:grid-cols-6">
        <Figure label="Clients" value={String(t.active_clients)} />
        <Figure label="With a plan" value={String(t.clients_with_plan)} />
        <Figure label="Renewed" value={String(t.clients_renewed)} />
        <Figure label="Lapsed" value={String(t.clients_lapsed)} />
        <Figure label="Visits" value={String(t.client_visits)} />
        <Figure label="Per client" value={String(t.avg_visits_per_client)} />
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Figure label="Membership revenue" value={formatINR(Number(t.membership_revenue))} />
        <Figure label="Training fees a month" value={formatINR(Number(t.pt_fee_monthly))} />
        <Figure label="Your share" value={formatINR(Number(t.owner_cut))} />
        <Figure label="Trainer share" value={formatINR(Number(t.trainer_pay))} />
      </div>

      <MarginForm key={t.margin_percent} trainer={t} />
      <Clients trainerId={t.trainer_user_id} />
    </section>
  )
}

export default function TrainersPage() {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]['value']>('30')
  const query = useTrainerStats(Number(period))
  return (
    <>
      <h1 className="mb-2 text-4xl font-black">Trainers</h1>
      <div className="mb-4">
        <Dropdown label="Period" value={period} options={[...PERIODS]} onChange={setPeriod} />
      </div>
      <QueryList query={query} emptyTitle="No trainers yet" emptyHint="Trainer accounts show up here once they exist.">
        {(rows) => (
          <div className="flex flex-col gap-[var(--tile-gap)]">
            {rows.map((t) => (
              <TrainerCard key={t.trainer_user_id} t={t} />
            ))}
          </div>
        )}
      </QueryList>
    </>
  )
}
