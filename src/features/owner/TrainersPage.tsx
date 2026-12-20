import { SearchBar, SearchField } from '@/components/shared/SearchField'
import { ArrowsClockwise, Barbell, Footprints, IdentificationCard, Plus, UserMinus, Wallet, type Icon } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { useState } from 'react'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Dropdown } from '@/components/shared/Dropdown'
import { Amount, CompactRow, ListCard, ListRow, Avatar, StatStrip } from '@/components/shared/ListCard'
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
import { btn as btnCls } from '@/components/shared/styles'

type Trainer = NonNullable<ReturnType<typeof useTrainerStats>['data']>[number]

const PERIODS = [
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last year' },
] as const
const input = 'h-12 w-full rounded-full border border-[var(--border-strong)] bg-background px-4 text-base'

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
      <button type="submit" disabled={!valid || save.isPending} className={btnCls('primary', 'lg', 'lg:w-fit')}>{save.isPending ? <><Spinner />Saving…</> : 'Save'}</button>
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
      <input id={`f-${linkId}`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className="h-11 w-24 rounded-full border border-[var(--border-strong)] bg-background px-4 text-base tabular-nums" />
      <button type="submit" disabled={!valid || n === fee || save.isPending} className={btnCls('secondary', 'sm')}>Save</button>
      <button type="button" onClick={onDone} className={btnCls('quiet', 'sm')}>Cancel</button>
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
  const [dropC, setDropC] = useState<{ id: string; name: string } | null>(null)

  const name = (id: string) => directory.data?.get(id)?.full_name ?? directory.data?.get(id)?.email ?? 'Member'
  const mine = (links.data ?? []).filter((l) => l.trainer_user_id === trainerId)
  const taken = new Set((links.data ?? []).map((l) => l.member_user_id))
  const options = (members.data ?? []).filter((m) => !taken.has(m.user_id))
  const feeN = Number(fee)
  const canAdd = !!memberId && fee.trim() !== '' && Number.isFinite(feeN) && feeN >= 0

  return (
    <div className="flex flex-col gap-3">
      <ConfirmSheet open={!!dropC} title={`End ${dropC?.name ?? ''} as a client?`} confirmLabel="End as client" danger pending={end.isPending} onConfirm={() => { if (dropC) end.mutate(dropC.id); setDropC(null) }} onClose={() => setDropC(null)} />
      {adding && (
        <OpensHere title="Add a trainer" onClose={() => setAdding(false)}>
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
              <button type="submit" disabled={!canAdd || assign.isPending} className={btnCls('primary', 'lg', 'lg:w-fit')}>{assign.isPending ? <><Spinner />Adding…</> : 'Add client'}</button>
              <button type="button" onClick={() => setAdding(false)} className={btnCls('secondary', 'lg', 'lg:w-fit')}>Cancel</button>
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
              to={`/owner/members/${l.member_user_id}`}
              avatar={<Avatar name={name(l.member_user_id)} />}
              title={name(l.member_user_id)}
              phone={directory.data?.get(l.member_user_id)?.phone ?? null}
              meta={`Since ${shortDate(l.started_on)} · ${formatINR(Number(l.monthly_fee))} a month`}
              action={
                <RowMenu label={`Actions for ${name(l.member_user_id)}`}>
                  {(close) => (
                    <>
                      <MenuItem onClick={() => { close(); setEditing(l.id) }}>Change fee</MenuItem>
                      <MenuItem danger disabled={end.isPending} onClick={() => { close(); setDropC({ id: l.id, name: name(l.member_user_id) }) }}>End as client</MenuItem>
                    </>
                  )}
                </RowMenu>
              }
            />
          ),
        )}
      </ListCard>
    </div>
  )
}

/** One trainer's figures, cut and clients: the Clients tab of their Team page. Figures sit in a small grid (many
 *  trainers each with many clients, so no big tiles). */
export function TrainerClientsPanel({ t, part = 'all' }: { t: Trainer; part?: 'all' | 'main' | 'side' }) {
  // Four tiles for what the owner checks first, then the rest as icon rows in one card, then the cut, then the clients.
  const more: { k: string; v: string | number; Icon: Icon }[] = [
    { k: 'With a plan', v: t.clients_with_plan, Icon: IdentificationCard },
    { k: 'Renewed', v: t.clients_renewed, Icon: ArrowsClockwise },
    { k: 'Lapsed', v: t.clients_lapsed, Icon: UserMinus },
    { k: 'Visits per client', v: t.avg_visits_per_client, Icon: Footprints },
    { k: 'Membership revenue', v: formatINR(Number(t.membership_revenue)), Icon: Wallet },
    { k: 'Training fees a month', v: formatINR(Number(t.pt_fee_monthly)), Icon: Barbell },
  ]
  const strip = (
    <StatStrip uniform items={[
      { label: 'Clients', value: t.active_clients },
      { label: 'Client visits', value: t.client_visits },
      { label: 'Your share', value: formatINR(Number(t.owner_cut)) },
      { label: 'Trainer share', value: formatINR(Number(t.trainer_pay)) },
    ]} />
  )
  const last30 = (
    <section aria-label="Last 30 days" className="rounded-[var(--radius-lg)] border bg-card p-4">
      <h2 className="text-lg font-extrabold">Last 30 days</h2>
      <p className="mt-1 text-sm font-medium text-[var(--text-muted)]">They keep {100 - Number(t.margin_percent)}% of training fees</p>
      <ul className="mt-2 divide-y divide-dashed divide-border">
        {more.map(({ k, v, Icon }) => (
          <li key={k} className="flex items-center gap-3 py-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--success)] text-black"><Icon size={18} weight="fill" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1 font-semibold">{k}</span>
            <span className="font-bold tabular-nums">{v}</span>
          </li>
        ))}
      </ul>
      <MarginForm key={t.margin_percent} trainer={t} />
    </section>
  )
  // Beside the pay slip (part="side") the 30-day card fills the right column; "main" is the figures and the client list.
  if (part === 'side') return last30
  if (part === 'main') return <>{strip}<Clients trainerId={t.trainer_user_id} /></>
  return (
    <>
      {strip}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start [&>*]:min-w-0">
        {last30}
        <Clients trainerId={t.trainer_user_id} />
      </div>
    </>
  )
}

export default function TrainersPage() {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]['value']>('30')
  const query = useTrainerStats(Number(period))
  const directory = useDirectory()
  const [q, setQ] = useState('')
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Trainers</h1>
        <Link to="/owner/invitations?type=trainer&add=1" aria-label="Add a trainer" className={btnCls('primary', 'sm', 'min-w-11 max-[399px]:px-0')}>
          <Plus size={18} weight="bold" aria-hidden="true" />
          <span className="max-[399px]:sr-only">Add trainer</span>
        </Link>
      </div>
      <SearchBar
        count={(query.data ?? []).filter((t) => t.display_name.toLowerCase().includes(q.trim().toLowerCase())).length}
        noun={['trainer', 'trainers']}
        filters={<Dropdown label="Period" value={period} options={[...PERIODS]} onChange={setPeriod} />}
      >
        <SearchField value={q} onChange={setQ} label="Search trainers" className="w-full" />
      </SearchBar>
      <QueryList query={query} emptyTitle="No trainers yet" emptyHint="Tap Add trainer to send a trainer their registration link.">
        {(rows) => {
          const total = (f: (t: Trainer) => number) => rows.reduce((n, t) => n + f(t), 0)
          return (
            <>
              <StatStrip items={[
                { label: 'Clients', value: total((t) => t.active_clients) },
                { label: 'Your share', value: formatINR(total((t) => Number(t.owner_cut))) },
                { label: 'Trainer share', value: formatINR(total((t) => Number(t.trainer_pay))) },
              ]} />
              {/* One row per trainer; their figures, cut and clients open on their Team page. */}
              <ListCard empty={rows.some((t) => t.display_name.toLowerCase().includes(q.trim().toLowerCase())) ? undefined : 'No trainer matches'}>
                {rows.filter((t) => t.display_name.toLowerCase().includes(q.trim().toLowerCase())).map((t) => (
                  <CompactRow
                    key={t.trainer_user_id}
                    to={`/owner/team/${t.trainer_user_id}?tab=clients`}
                    avatar={<Avatar name={t.display_name} />}
                    title={t.display_name}
                    phone={directory.data?.get(t.trainer_user_id)?.phone ?? null}
                    meta={`${t.active_clients} ${t.active_clients === 1 ? 'client' : 'clients'} · ${t.client_visits} visits · ${t.margin_percent}% your cut`}
                    value={<Amount value={formatINR(Number(t.owner_cut))} />}
                  />
                ))}
              </ListCard>
            </>
          )
        }}
      </QueryList>
    </>
  )
}
