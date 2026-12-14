import { Plus } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { useState } from 'react'
import { Dropdown } from '@/components/shared/Dropdown'
import { CompactRow, ListCard, ListRow, RowTag, StatStrip } from '@/components/shared/ListCard'
import { AddAction } from '@/components/shared/ListToolbar'
import { OpensHere } from '@/components/shared/OpensHere'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { shortDate } from '@/lib/short'
import { QueryList } from '@/components/shared/QueryState'
import { formatINR } from '@/lib/format'
import { useDirectory, useMembers, useTrainerStats } from './api'
import { useAssignClient, useEndClient, useSetClientFee, useSetTrainerMargin, useTrainerClients } from './people-api'
import { Select } from '@/components/shared/Select'
import { buttonRow } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'

type Trainer = NonNullable<ReturnType<typeof useTrainerStats>['data']>[number]

const PERIODS = [
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last year' },
] as const
const input = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-3 text-base'
const btn = 'h-12 rounded-full px-5 text-sm font-semibold disabled:opacity-50 lg:w-fit'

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
      <button type="submit" disabled={!valid || save.isPending} className={`${btn} bg-accent text-accent-foreground`}>{save.isPending ? <><Spinner />Saving…</> : 'Save'}</button>
    </form>
  )
}

function FeeEditor({ linkId, fee, onDone }: { linkId: string; fee: number; onDone: () => void }) {
  const save = useSetClientFee()
  const [value, setValue] = useState(String(fee))
  const n = Number(value)
  const valid = value.trim() !== '' && Number.isFinite(n) && n >= 0
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate({ linkId, fee: n }, { onSuccess: onDone })
      }}
    >
      <label className="sr-only" htmlFor={`f-${linkId}`}>Monthly fee in rupees</label>
      <input id={`f-${linkId}`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className="h-10 w-24 rounded-md border border-[var(--border-strong)] bg-background px-2 text-base tabular-nums" />
      <button type="submit" disabled={!valid || n === fee || save.isPending} className="h-10 rounded-full border px-4 text-sm font-medium disabled:opacity-40">Save</button>
      <button type="button" onClick={onDone} className="h-10 rounded-full px-3 text-sm font-medium text-muted-foreground hover:bg-foreground/10">Cancel</button>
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
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)

  const name = (id: string) => directory.data?.get(id)?.full_name ?? directory.data?.get(id)?.email ?? 'Member'
  const mine = (links.data ?? []).filter((l) => l.trainer_user_id === trainerId)
  const taken = new Set((links.data ?? []).map((l) => l.member_user_id))
  const options = (members.data ?? []).filter((m) => !taken.has(m.user_id))
  const feeN = Number(fee)
  const canAdd = !!memberId && fee.trim() !== '' && Number.isFinite(feeN) && feeN >= 0

  return (
    <div className="mt-5 flex flex-col gap-3">
      {adding && (
        <OpensHere>
          <form
            className="flex flex-col gap-2 rounded-[var(--radius-lg)] border bg-card p-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (canAdd) assign.mutate({ trainerId, memberId, fee: feeN }, { onSuccess: () => { setMemberId(''); setFee(''); setAdding(false) } })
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
            <div className={buttonRow}>
              <button type="submit" disabled={!canAdd || assign.isPending} className={`${btn} bg-accent text-accent-foreground`}>{assign.isPending ? <><Spinner />Adding…</> : 'Add client'}</button>
              <button type="button" onClick={() => setAdding(false)} className={`${btn} border`}>Cancel</button>
            </div>
          </form>
        </OpensHere>
      )}
      <ListCard
        title="Clients"
        className="bg-transparent"
        actions={!adding && <AddAction label="Add a client" onClick={() => setAdding(true)} />}
        empty={mine.length === 0 ? 'No clients yet' : undefined}
      >
        {mine.map((l) =>
          editing === l.id ? (
            <ListRow key={l.id}>
              <p className="mb-2 truncate font-semibold">{name(l.member_user_id)}</p>
              <OpensHere><FeeEditor linkId={l.id} fee={Number(l.monthly_fee)} onDone={() => setEditing(null)} /></OpensHere>
            </ListRow>
          ) : (
            <CompactRow
              key={l.id}
              title={name(l.member_user_id)}
              meta={`Since ${shortDate(l.started_on)}`}
              value={
                <span className="flex items-center gap-1">
                  <span className="whitespace-nowrap text-sm font-semibold tabular-nums">{formatINR(Number(l.monthly_fee))}/mo</span>
                  <RowMenu label={`Actions for ${name(l.member_user_id)}`}>
                    {(close) => (
                      <>
                        <MenuItem onClick={() => { close(); setEditing(l.id) }}>Change fee</MenuItem>
                        <MenuItem danger disabled={end.isPending} onClick={() => { close(); if (window.confirm(`End ${name(l.member_user_id)} as a client?`)) end.mutate(l.id) }}>End as client</MenuItem>
                      </>
                    )}
                  </RowMenu>
                </span>
              }
            />
          ),
        )}
      </ListCard>
    </div>
  )
}

function TrainerCard({ t }: { t: Trainer }) {
  return (
    <section className="rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-lg font-extrabold">{t.display_name}</h2>
        <RowTag>{t.margin_percent}% cut</RowTag>
      </div>

      <div className="mt-4">
        <StatStrip items={[
          { label: 'Clients', value: t.active_clients },
          { label: 'With a plan', value: t.clients_with_plan },
          { label: 'Renewed', value: t.clients_renewed },
          { label: 'Lapsed', value: t.clients_lapsed },
          { label: 'Visits', value: t.client_visits },
          { label: 'Per client', value: t.avg_visits_per_client },
        ]} />
        <StatStrip items={[
          { label: 'Membership revenue', value: formatINR(Number(t.membership_revenue)) },
          { label: 'Training fees a month', value: formatINR(Number(t.pt_fee_monthly)) },
          { label: 'Your share', value: formatINR(Number(t.owner_cut)) },
          { label: 'Trainer share', value: formatINR(Number(t.trainer_pay)) },
        ]} />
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
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Trainers</h1>
        <Link to="/owner/invitations?type=trainer&add=1" aria-label="Add a trainer" className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent pl-3 pr-4 text-sm font-semibold text-accent-foreground hover:brightness-110 max-[399px]:px-0">
          <Plus size={18} weight="bold" aria-hidden="true" />
          <span className="max-[399px]:sr-only">Add trainer</span>
        </Link>
      </div>
      <div className="mb-4">
        <Dropdown label="Period" value={period} options={[...PERIODS]} onChange={setPeriod} />
      </div>
      <QueryList query={query} emptyTitle="No trainers yet" emptyHint="Tap Add trainer to send a trainer their registration link.">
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
