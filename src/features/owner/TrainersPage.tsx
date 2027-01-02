import { DataToolbar } from '@/components/shared/DataTable'
import { floatingBtn } from '@/components/shared/styles'
import { ArrowsClockwise, Barbell, CaretDown, Footprints, IdentificationCard, Plus, UserMinus, UserPlus, Wallet, type Icon } from '@phosphor-icons/react'
import { useState } from 'react'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Dropdown } from '@/components/shared/Dropdown'
import { Avatar } from '@/components/shared/ListCard'
import { Block, PageHead, Row, RowGroup } from '@/components/kit'
import { OpensHere } from '@/components/shared/OpensHere'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { shortDate } from '@/lib/short'
import { useWide } from '@/lib/useWide'
import { QueryList } from '@/components/shared/QueryState'
import { formatINR } from '@/lib/format'
import { useDirectory, useMembers, useTrainerStats } from './api'
import { useAssignClient, useEndClient, useSetClientFee, useSetTrainerMargin, useTrainerClients } from './people-api'
import { buttonRow, Field, SelectField } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'
import { btn as btnCls } from '@/components/shared/styles'
import { AddPersonSheet } from './AddPerson'

type Trainer = NonNullable<ReturnType<typeof useTrainerStats>['data']>[number]

const PERIODS = [
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last year' },
] as const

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
        <Field label="Gym’s share (%)" id={`m-${trainer.trainer_user_id}`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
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
            <SelectField label="Add a client" id={`a-${trainerId}`} value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="">Choose a member</option>
              {options.map((m) => (
                <option key={m.user_id} value={m.user_id}>{name(m.user_id)}</option>
              ))}
            </SelectField>
            <Field label="Monthly fee (₹)" placeholder="Monthly fee" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} />
            {assign.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't add the client. Try again.</p>}
            <div className={buttonRow}>
              <button type="submit" disabled={!canAdd || assign.isPending} className={btnCls('primary', 'lg', 'lg:w-fit')}>{assign.isPending ? <><Spinner />Adding…</> : 'Add client'}</button>
              <button type="button" onClick={() => setAdding(false)} className={btnCls('secondary', 'lg', 'lg:w-fit')}>Cancel</button>
            </div>
          </form>
        </OpensHere>
      )}
      <RowGroup
        title="Clients"
        count={mine.length}
        action={adding ? undefined : { label: 'Add a client', Icon: Plus, onClick: () => setAdding(true) }}
        empty="No clients yet"
      >
        {mine.map((l) =>
          editing === l.id ? (
            <li key={l.id} className="py-2">
              <p className="mb-2 truncate font-bold">{name(l.member_user_id)}</p>
              <OpensHere><FeeEditor linkId={l.id} fee={Number(l.monthly_fee)} onDone={() => setEditing(null)} /></OpensHere>
            </li>
          ) : (
            <Row
              key={l.id}
              to={`/owner/members/${l.member_user_id}`}
              avatar={<Avatar name={name(l.member_user_id)} />}
              title={name(l.member_user_id)}
              line={<><span className="money">{formatINR(Number(l.monthly_fee))}</span> a month<span className="max-lg:hidden"> · since {shortDate(l.started_on)}</span></>}
              menu={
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
      </RowGroup>
    </div>
  )
}

/** One trainer's figures, cut and clients: the Clients tab of their Team page. Figures sit in a small grid (many
 *  trainers each with many clients, so no big tiles). */
export function TrainerClientsPanel({ t, part = 'all' }: { t: Trainer; part?: 'all' | 'main' | 'side' | 'phone' }) {
  // Four tiles for what the owner checks first, then the rest as icon rows in one card, then the cut, then the clients.
  const more: { k: string; v: string | number; Icon: Icon }[] = [
    { k: 'With a plan', v: t.clients_with_plan, Icon: IdentificationCard },
    { k: 'Renewed', v: t.clients_renewed, Icon: ArrowsClockwise },
    { k: 'Lapsed', v: t.clients_lapsed, Icon: UserMinus },
    { k: 'Visits per client', v: t.avg_visits_per_client, Icon: Footprints },
    { k: 'Membership revenue', v: formatINR(Number(t.membership_revenue)), Icon: Wallet },
    { k: 'Training fees a month', v: formatINR(Number(t.pt_fee_monthly)), Icon: Barbell },
  ]
  const share = formatINR(Number(t.owner_cut))
  const theirs = formatINR(Number(t.trainer_pay))
  const fit = share.length > theirs.length ? share : theirs
  const strip = (
    <div className="grid grid-cols-2 gap-2">
      <Block tone="ink" label="Clients" figure={String(t.active_clients)} fit={fit} />
      <Block tone="ink" label="Client visits" figure={String(t.client_visits)} fit={fit} />
      <Block tone="money" label="Gym’s share" figure={share} fit={fit} />
      <Block tone="money" label="Trainer share" figure={theirs} fit={fit} />
    </div>
  )
  // On a phone: the money, the clients, and the rest of the figures and the share behind one row.
  if (part === 'phone') return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Block tone="money" label="Gym’s share" figure={share} fit={fit} />
        <Block tone="money" label="Trainer share" figure={theirs} fit={fit} />
      </div>
      <Clients trainerId={t.trainer_user_id} />
      <details className="group kit-tone-ink kit-card rounded-[var(--radius-lg)]">
        <summary className="flex h-14 cursor-pointer list-none items-center justify-between px-4 text-base font-bold [&::-webkit-details-marker]:hidden">
          Last 30 days and share<CaretDown size={18} weight="bold" aria-hidden="true" className="transition-transform duration-[var(--dur-fast)] group-open:rotate-180" />
        </summary>
        <dl className="flex flex-col gap-2 px-4">
          {[{ k: 'Client visits', v: t.client_visits }, ...more].map(({ k, v }) => (
            <div key={k} className="flex items-center justify-between gap-3 text-base"><dt>{k}</dt><dd className={`font-bold tabular-nums ${String(v).includes('₹') ? 'money' : ''}`}>{v}</dd></div>
          ))}
        </dl>
        <div className="px-4 pb-4"><MarginForm key={t.margin_percent} trainer={t} /></div>
      </details>
    </>
  )
  const last30 = (
    <section aria-label="Last 30 days" className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4">
      <h2 className="text-lg font-extrabold">Last 30 days</h2>
      <ul className="mt-2 divide-y divide-dashed divide-border">
        {more.map(({ k, v, Icon }) => (
          <li key={k} className="flex items-center gap-3 py-2">
            <Icon size={28} weight="fill" className="shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 font-semibold">{k}</span>
            <span className={`font-bold tabular-nums ${String(v).includes('₹') ? 'money' : ''}`}>{v}</span>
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
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const wide = useWide()
  const rows = query.data
  const total = (f: (t: Trainer) => number) => (rows ?? []).reduce((n, t) => n + f(t), 0)
  const share = rows ? formatINR(total((t) => Number(t.owner_cut))) : '–'
  const theirs = rows ? formatINR(total((t) => Number(t.trainer_pay))) : '–'
  const fit = share.length > theirs.length ? share : theirs
  const shown = (rows ?? []).filter((t) => t.display_name.toLowerCase().includes(q.trim().toLowerCase()))
  const tiles = (
    <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-3">
      <Block tone="orange" className="col-span-2 lg:col-span-1" label="Clients" figure={rows ? String(total((t) => t.active_clients)) : '–'} fit={fit} loading={query.isPending} />
      <Block tone="money" label="Your share" figure={share} fit={fit} loading={query.isPending} />
      <Block tone="money" label="Trainer share" figure={theirs} fit={fit} loading={query.isPending} />
    </div>
  )
  return (
    <>
      <PageHead title="Trainers" />
      {adding && <AddPersonSheet staff onClose={() => setAdding(false)} />}
      {!wide && <button type="button" data-floating onClick={() => setAdding(true)} className={floatingBtn}><UserPlus weight="fill" aria-hidden="true" />Add staff</button>}
      {wide && tiles}
      <DataToolbar search={q} onSearch={setQ} placeholder="Search trainers"
        filters={<Dropdown label="Period" value={period} options={[...PERIODS]} onChange={setPeriod} />}
        action={wide ? <button type="button" onClick={() => setAdding(true)} className={btnCls('primary', 'lg')}><Plus weight="bold" aria-hidden="true" />Add staff</button> : undefined}
      />
      {!wide && tiles}
      {wide && (
        <div className="flex min-h-12 items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">Trainers <span className="ml-2 tabular-nums text-muted-foreground" aria-live="polite">{rows ? shown.length : ''}</span></h2>
        </div>
      )}
      <QueryList query={query} emptyTitle="No trainers yet" emptyHint={wide ? 'Choose Add staff to add one.' : 'Tap Add staff to add one.'}>
        {() => (
          // One row per trainer; their figures, cut and clients open on their Team page.
          <div className="pb-16 lg:pb-0">
            <RowGroup title="Trainers" bare={wide} count={shown.length} empty="No trainer matches">
              {shown.map((t) => (
                <Row
                  key={t.trainer_user_id}
                  to={`/owner/team/${t.trainer_user_id}?tab=clients`}
                  avatar={<Avatar name={t.display_name} />}
                  title={t.display_name}
                  line={<><span className="money">{formatINR(Number(t.owner_cut))}</span> yours · {t.active_clients} {t.active_clients === 1 ? 'client' : 'clients'}<span className="max-lg:hidden"> · {t.client_visits} visits</span></>}
                />
              ))}
            </RowGroup>
          </div>
        )}
      </QueryList>
    </>
  )
}
