import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { SearchField } from '@/components/shared/SearchField'
import { OpensHere } from '@/components/shared/OpensHere'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { CaretDown, DotsSixVertical } from '@phosphor-icons/react'
import { useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useSearchParams, useLocation } from 'react-router'
import { z } from 'zod'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Field, primaryBtn, SelectField, buttonRow } from '@/components/shared/Field'
import { ListCard, ListRow } from '@/components/shared/ListCard'
import { AddAction, CsvIconAction, EmptyAdd } from '@/components/shared/ListToolbar'
import { levelFill, type LevelKey } from '@/lib/occupancy'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { downloadCsv } from '@/lib/csv'
import { formatAgo } from '@/lib/format'
import { useEventLogRange } from './attendance-api'
import { todayIst } from './ist'
import {
  useDeviceMappings, useDevices, useDirectory, useMembers, useRegisterDevice, useRevokeMapping, useSetMapping, useStaff,
} from './api'
import { useCancelEnrollment, useDeviceSettings, useEnqueueMember, useEnrollmentQueue, useMoveEnrollment, useSetDeviceStatus, useSetEnforcement } from './devices-api'
import { useNow } from '@/lib/useNow'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

type Device = NonNullable<ReturnType<typeof useDevices>['data']>[number]

/** A reader sends a heartbeat every few minutes. Green means one arrived within WORKING_MIN, red means silence for over OFFLINE_MIN. */
const WORKING_MIN = 5
const OFFLINE_MIN = 30

const span = (min: number) => (min < 1 ? 'a moment' : min < 60 ? `${min} min` : min < 1440 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} days`)

/** One answer to "is this reader working?", shared by the door tile and the reader row so they never disagree. */
function doorHealth(d: Device, now: number): { level: LevelKey; word: string; line: string | null } {
  const silent = d.last_heartbeat_at ? Math.max(0, Math.floor((now - new Date(d.last_heartbeat_at).getTime()) / 60000)) : null
  if (d.status === 'INACTIVE') return { level: 'full', word: 'Off', line: 'Turned off' }
  if (silent === null || silent > OFFLINE_MIN) return { level: 'full', word: 'Offline', line: silent === null ? 'Never connected' : `No signal for ${span(silent)}` }
  if (silent > WORKING_MIN) return { level: 'mid', word: 'Quiet', line: `No signal for ${span(silent)}` }
  return { level: 'low', word: 'Working', line: null }
}

function DoorTile({ d, lastTap, refused }: { d: Device; lastTap: string | null; refused: number | null }) {
  const now = useNow(30_000)
  const { level, word, line: healthLine } = doorHealth(d, now)
  const line = healthLine ?? (lastTap ? `Last tap ${formatAgo(lastTap)}` : 'No taps today')
  const refusedText = refused === null ? '–' : String(refused)
  return (
    <div
      role="status"
      aria-label={`${d.device_name}: ${word}. ${line}. Refused today: ${refusedText}.`}
      className="tile flex flex-col rounded-[var(--radius-lg)] p-4 text-[var(--occ-fg)] lg:p-4"
      style={{ backgroundColor: level === 'full' ? 'var(--ref-red)' : level === 'mid' ? 'var(--ref-yellow)' : levelFill(level) }}
    >
      <p className="flex h-6 items-center truncate text-base font-extrabold leading-none opacity-90">{d.device_name}</p>
      <p className="mt-2 font-dot text-5xl leading-none">{word}</p>
      <div className="mt-3 text-base">
        <p>{line}</p>
        <Link to="/owner/attendance?tab=log&range=today&result=rejected" className="relative mt-1 inline-flex min-h-6 items-center font-semibold underline underline-offset-2 before:absolute before:inset-x-0 before:-inset-y-2.5 before:content-['']">
          Refused today: {refusedText}
        </Link>
      </div>
    </div>
  )
}

function DoorStatus({ onWaiting }: { onWaiting: () => void }) {
  const devices = useDevices()
  const queue = useEnrollmentQueue()
  const today = todayIst()
  const log = useEventLogRange(today, today, 500)
  const live = (devices.data ?? []).filter((d) => d.status !== 'REVOKED')
  const waiting = queue.data?.length ?? 0
  if (devices.isPending) return <div className="skeleton h-40 rounded-[var(--radius-lg)]" aria-busy="true" aria-label="Loading" />
  return (
    <div className="flex flex-col gap-3">
      {live.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {live.map((d) => {
            const mine = (log.data ?? []).filter((e) => e.device_name === d.device_name)
            const lastTap = mine.reduce<string | null>((a, e) => (!a || e.device_timestamp > a ? e.device_timestamp : a), null)
            return <DoorTile key={d.id} d={d} lastTap={lastTap} refused={log.data ? mine.filter((e) => e.processing_status === 'REJECTED').length : null} />
          })}
        </div>
      )}
      {waiting > 0 && (
        <button type="button" onClick={onWaiting} className="flex h-12 items-center self-start text-sm font-semibold underline underline-offset-2">
          {waiting} waiting to register
        </button>
      )}
    </div>
  )
}

const pill = 'rounded-full px-3 py-1 text-xs font-medium'
const formCard = 'rounded-[var(--radius-lg)] border bg-card p-4 lg:p-6'

/** The database sends plain sentences for the cases staff can fix (id taken, already in the queue). */
function serverMessage(error: unknown, fallback: string) {
  const message = (error as { message?: string } | null)?.message
  return message && !/permission|violates|syntax|function/i.test(message) ? message : fallback
}

function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (next: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="grid h-11 w-12 shrink-0 place-items-center disabled:opacity-50">
      <span className={`relative h-6 w-11 rounded-full transition-colors duration-[var(--dur-fast)] ${on ? 'bg-accent' : 'bg-[var(--border-strong)]'}`}>
        <span className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform duration-[var(--dur-fast)] ease-[var(--ease-in-out)] motion-reduce:transition-none ${on ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  )
}

const registerSchema = z.object({
  identifier: z.string().trim().regex(/^[A-Za-z0-9._-]{3,64}$/, '3 to 64 letters, digits, dot, dash or underscore'),
  name: z.string().trim().min(2, 'Add a name').max(80, 'Keep it under 80 characters'),
})
type RegisterValues = z.infer<typeof registerSchema>

function RegisterForm({ onDone }: { onDone: () => void }) {
  const register_ = useRegisterDevice()
  const [created, setCreated] = useState<{ device_identifier: string; secret: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const { register, handleSubmit, reset, formState } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) })

  if (created) {
    return (
      <div role="status" className="rounded-[var(--radius-lg)] border-2 border-dashed border-[var(--border-strong)] bg-tile-sand p-4 text-tile-sand-fg">
        <p className="font-semibold">Secret for {created.device_identifier}</p>
        <p className="mt-1 text-sm">Shown once. Copy it now.</p>
        <p className="mt-2 break-all rounded-md bg-black/10 p-2 font-mono text-xs">{created.secret}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className="h-11 rounded-full bg-black px-4 text-sm font-semibold text-white"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(created.secret)
                setCopied(true)
              } catch {
                setCopied(false)
              }
            }}
          >
            {copied ? 'Copied' : 'Copy secret'}
          </button>
          <button type="button" className={btn('secondary', 'sm')} onClick={onDone}>
            I have saved it
          </button>
        </div>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit((v) => register_.mutate(v, { onSuccess: (d) => { setCreated(d); reset() } }))}
      className={`${formCard} flex flex-col gap-3`}
      noValidate
    >
      <h2 className="text-lg font-extrabold leading-none">New reader</h2>
      <Field label="Reader ID (the reader uses this)" autoCapitalize="none" error={formState.errors.identifier?.message} {...register('identifier')} />
      <Field label="Name (for you)" error={formState.errors.name?.message} {...register('name')} />
      {register_.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't add the reader. That ID may already be in use.</p>}
      <div className={buttonRow}>
        <button type="submit" disabled={register_.isPending} className={primaryBtn}>{register_.isPending ? <><Spinner />Adding…</> : 'Add reader'}</button>
        <button type="button" onClick={onDone} className={btn('quiet', 'lg')}>Cancel</button>
      </div>
    </form>
  )
}


const DOT: Record<string, string> = { ACTIVE: 'bg-[var(--success)]', INACTIVE: 'bg-[var(--border-strong)]', REVOKED: 'bg-[var(--danger)]' }
const STATUS_LABEL: Record<string, string> = { ACTIVE: 'On', INACTIVE: 'Off', REVOKED: 'Revoked' }
// An On reader's dot follows its health, matching its door tile: working, quiet, offline.
const HEALTH_DOT: Partial<Record<LevelKey, string>> = { low: 'bg-[var(--occ-low)]', mid: 'bg-[var(--occ-mid)]', full: 'bg-[var(--occ-full)]' }

function ReaderRow({ d }: { d: Device }) {
  const health = doorHealth(d, useNow(30_000))
  const setStatus = useSetDeviceStatus()
  const [asking, setAsking] = useState(false)
  const [askRevoke, setAskRevoke] = useState(false)
  const revoked = d.status === 'REVOKED'
  const on = d.status === 'ACTIVE'
  const revoke = () => setAskRevoke(true)
  return (
    <ListRow className={`!py-2 ${revoked ? 'opacity-60' : ''}`}>
      <ConfirmSheet open={askRevoke} title={`Revoke ${d.device_name}?`} body="This is permanent. Its secret stops working and it cannot be turned on again." confirmLabel="Revoke reader" danger pending={setStatus.isPending} onConfirm={() => { setStatus.mutate({ deviceId: d.id, status: 'REVOKED' }); setAskRevoke(false) }} onClose={() => setAskRevoke(false)} />
      <div className="flex items-center gap-3">
        <span aria-label={d.status === 'ACTIVE' ? health.word : (STATUS_LABEL[d.status] ?? d.status)} role="img" className={`size-2.5 shrink-0 rounded-full ${d.status === 'ACTIVE' ? HEALTH_DOT[health.level] : (DOT[d.status] ?? 'bg-secondary')}`} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{d.device_name}</p>
          <p className="text-xs text-[var(--text-faint)]">
            {revoked ? 'Revoked' : d.last_heartbeat_at ? `Last seen ${formatAgo(d.last_heartbeat_at)}` : 'Never connected'}
          </p>
        </div>
        {!revoked && (
          <Switch
            on={on}
            label={`Reader ${d.device_name} is ${on ? 'on' : 'off'}`}
            disabled={setStatus.isPending}
            onChange={(next) => (next ? setStatus.mutate({ deviceId: d.id, status: 'ACTIVE' }) : setAsking(true))}
          />
        )}
        {!revoked && (
          <RowMenu label={`More for ${d.device_name}`} note={`Reader ID ${d.device_identifier}`}>
            {(close) => <MenuItem danger onClick={() => { close(); revoke() }}>Revoke reader</MenuItem>}
          </RowMenu>
        )}
      </div>
      {asking && (
        <div role="alertdialog" aria-label="Turn off this reader" className="mb-2 mt-2 flex flex-wrap items-center gap-2 rounded-md bg-secondary p-3 text-sm">
          <span className="mr-auto font-medium">Turn off? Taps will be refused.</span>
          <button type="button" className={btn('secondary', 'sm')} onClick={() => { setAsking(false); setStatus.mutate({ deviceId: d.id, status: 'INACTIVE' }) }}>Turn off</button>
          <button type="button" className={btn('quiet', 'sm')} onClick={() => setAsking(false)}>Cancel</button>
        </div>
      )}
      {setStatus.isError && <p role="alert" className="mb-2 text-sm text-[var(--danger)]">{serverMessage(setStatus.error, "Couldn't change the reader. Only the owner can do this.")}</p>}
    </ListRow>
  )
}

function Readers() {
  const devices = useDevices()
  const [params] = useSearchParams()
  const [adding, setAdding] = useState(params.get('add') === '1')
  const [showRevoked, setShowRevoked] = useState(false)
  if (devices.isPending) return <ListSkeleton />
  if (devices.isError) return <p role="alert" className="text-sm">Couldn't load the readers</p>
  const live = devices.data.filter((d) => d.status !== 'REVOKED')
  const revoked = devices.data.filter((d) => d.status === 'REVOKED')
  const on = live.filter((d) => d.status === 'ACTIVE').length
  return (
    <div className="flex flex-col gap-4">
      {adding && <OpensHere title="Add a reader" onClose={() => setAdding(false)}><RegisterForm onDone={() => setAdding(false)} /></OpensHere>}
      <ListCard
        title="Readers"
        subtitle={`${on} on, ${live.length - on} off`}
        actions={!adding && <AddAction label="Add a reader" onClick={() => setAdding(true)} />}
        empty={live.length === 0 ? 'No readers yet' : undefined}
      >
        {live.map((d) => <ReaderRow key={d.id} d={d} />)}
      </ListCard>
      {revoked.length > 0 && (
        <div className="rounded-[var(--radius-lg)] border bg-card px-4 lg:px-6">
          <button type="button" aria-expanded={showRevoked} onClick={() => setShowRevoked((s) => !s)} className="flex h-12 w-full items-center justify-between text-sm font-medium text-muted-foreground">
            Revoked ({revoked.length})
            <CaretDown size={16} aria-hidden="true" className={showRevoked ? 'rotate-180' : ''} />
          </button>
          {showRevoked && <ul className="divide-y divide-dashed divide-border border-t border-dashed">{revoked.map((d) => <ReaderRow key={d.id} d={d} />)}</ul>}
        </div>
      )}
    </div>
  )
}

type Drag = { id: string; ids: string[]; tops: number[]; h: number; from: number; to: number; dy: number; settling: boolean; still: boolean }
const QUEUE_STATUS: Record<string, string> = { QUEUED: 'Waiting', CLAIMED: 'At the reader', ENROLLED: 'Saved' }

function Waiting() {
  const queue = useEnrollmentQueue()
  const cancel = useCancelEnrollment()
  const enqueue = useEnqueueMember()
  const move = useMoveEnrollment()
  const qc = useQueryClient()
  const [drag, setDrag] = useState<Drag | null>(null)
  const gesture = useRef({ y: 0, scroll: 0 })
  const members = useMembers()
  const staff = useStaff()
  const directory = useDirectory()
  const [adding, setAdding] = useState(false)
  const [person, setPerson] = useState('')
  const [dropQ, setDropQ] = useState<{ id: string; name: string } | null>(null)

  const queuedIds = new Set((queue.data ?? []).map((q) => q.member_user_id).filter(Boolean))
  const people = [
    ...(members.data ?? []).filter((m) => m.status === 'ACTIVE').map((m) => m.user_id),
    ...(staff.data ?? []).filter((s) => s.role === 'TRAINER' && s.status === 'ACTIVE').map((s) => s.user_id),
  ].filter((id, i, all) => all.indexOf(id) === i && !queuedIds.has(id))
  const nameOf = (id: string) => directory.data?.get(id)?.full_name ?? directory.data?.get(id)?.email ?? 'Member'

  if (queue.isPending) return <ListSkeleton />
  if (queue.isError) return <p role="alert" className="text-sm">Couldn't load the list</p>
  // People can be moved among those in the same state: waiting, or saved at the reader.
  const rows = queue.data
  const movable = (status: string) => status === 'QUEUED' || status === 'ENROLLED'
  const group = (status: string) => rows.filter((r) => r.status === status)
  const rank = (q: (typeof rows)[number]) => group(q.status).findIndex((r) => r.id === q.id) + 1
  const groupSize = (q: (typeof rows)[number]) => group(q.status).length

  // Pick a row up by its grip: it lifts, follows the pointer, the others slide out of its way, and it settles into the gap.
  const pickUp = (e: React.PointerEvent<HTMLButtonElement>, q: (typeof rows)[number]) => {
    if (e.button !== 0 || drag) return
    const ids = group(q.status).map((r) => r.id).filter((id) => document.querySelector(`[data-queue-row="${id}"]`))
    const boxes = ids.map((id) => document.querySelector(`[data-queue-row="${id}"]`)!.getBoundingClientRect())
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* no live pointer to capture (a pen or a test): the move still arrives */ }
    gesture.current = { y: e.clientY, scroll: window.scrollY }
    const from = ids.indexOf(q.id)
    setDrag({ id: q.id, ids, tops: boxes.map((b) => b.top + window.scrollY), h: boxes[from].height, from, to: from, dy: 0, settling: false, still: window.matchMedia('(prefers-reduced-motion: reduce)').matches })
  }
  const carry = (e: React.PointerEvent) => {
    if (!drag || drag.settling) return
    const dy = e.clientY - gesture.current.y + (window.scrollY - gesture.current.scroll)
    const centre = drag.tops[drag.from] + drag.h / 2 + dy
    const to = drag.ids.reduce((n, _id, k) => (k !== drag.from && drag.tops[k] + drag.h / 2 < centre ? n + 1 : n), 0)
    setDrag({ ...drag, dy, to })
  }
  const putDown = () => {
    if (!drag || drag.settling) return
    const settled = { ...drag, settling: true, dy: drag.tops[drag.to] - drag.tops[drag.from] }
    setDrag(settled)
    window.setTimeout(() => {
      if (settled.to !== settled.from) {
        // Show the new order at once (the rows are already sitting there), then tell the database.
        qc.setQueryData(['owner', 'enrollment-queue'], (old: typeof rows | undefined) => {
          if (!old) return old
          const order = settled.ids.slice()
          order.splice(settled.from, 1)
          order.splice(settled.to, 0, settled.id)
          const slots = old.map((r, i) => (settled.ids.includes(r.id) ? i : -1)).filter((i) => i >= 0)
          const next = old.slice()
          slots.forEach((slot, k) => { next[slot] = old.find((r) => r.id === order[k])! })
          let n = 0
          return next.map((r) => (r.status === 'QUEUED' ? { ...r, queue_position: ++n } : r))
        })
        move.mutate({ id: settled.id, position: settled.to + 1 }, { onError: () => qc.invalidateQueries({ queryKey: ['owner', 'enrollment-queue'] }) })
      }
      setDrag(null)
    }, settled.still ? 0 : 220)
  }
  // Where a row sits while someone is being carried: the others slide one slot out of the way.
  const rowStyle = (id: string, k: number): React.CSSProperties => {
    if (!drag) return {}
    const ease = 'cubic-bezier(0.16, 1, 0.3, 1)'
    if (id === drag.id) {
      return {
        translate: `0 ${drag.dy}px`, scale: drag.settling || drag.still ? 1 : 1.025, zIndex: 20,
        boxShadow: drag.settling ? 'none' : '0 14px 28px rgb(0 0 0 / 0.5), 0 3px 8px rgb(0 0 0 / 0.4)',
        transition: drag.still ? 'none' : drag.settling ? `translate 200ms ${ease}, scale 200ms ${ease}, box-shadow 200ms ${ease}` : `scale 160ms ${ease}, box-shadow 160ms ${ease}`,
      }
    }
    const gi = drag.ids.indexOf(id)
    if (gi < 0) return {}
    let shift = 0
    if (drag.from < drag.to && gi > drag.from && gi <= drag.to) shift = drag.tops[gi - 1] - drag.tops[gi]
    if (drag.from > drag.to && gi >= drag.to && gi < drag.from) shift = drag.tops[gi + 1] - drag.tops[gi]
    void k
    return { translate: `0 ${shift}px`, transition: drag.still ? 'none' : `translate 220ms ${ease}` }
  }
  return (
    <div className="flex flex-col gap-4">
      <ConfirmSheet open={!!dropQ} title={`Take ${dropQ?.name ?? ''} off the list?`} confirmLabel="Take off the list" danger pending={cancel.isPending} onConfirm={() => { if (dropQ) cancel.mutate(dropQ.id); setDropQ(null) }} onClose={() => setDropQ(null)} />
      <p className="text-sm text-muted-foreground">Press REGISTER on the reader to take the next person. Hold the grip to pick a name up and drop it where it should go, or use its menu.</p>
      {adding && (
        <OpensHere title="Add to the queue" onClose={() => setAdding(false)}>
        <form
          className={`${formCard} flex flex-col gap-3`}
          onSubmit={(e) => {
            e.preventDefault()
            if (person) enqueue.mutate(person, { onSuccess: () => { setPerson(''); setAdding(false) } })
          }}
        >
          <SelectField label="Member (new or lost fingerprint)" value={person} onChange={(e) => setPerson(e.target.value)}>
            <option value="">Choose…</option>
            {people.map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}
          </SelectField>
          {enqueue.isError && <p role="alert" className="text-sm text-[var(--danger)]">{serverMessage(enqueue.error, "Couldn't add. Try again.")}</p>}
          <div className={buttonRow}>
            <button type="submit" disabled={!person || enqueue.isPending} className={primaryBtn}>{enqueue.isPending ? <><Spinner />Adding…</> : 'Add to list'}</button>
            <button type="button" onClick={() => setAdding(false)} className={btn('quiet', 'lg')}>Cancel</button>
          </div>
        </form>
        </OpensHere>
      )}
      <ListCard
        title="Waiting for a fingerprint"
        subtitle={`${queue.data.length} waiting`}
        actions={!adding && <AddAction label="Add a member to the list" onClick={() => setAdding(true)} />}
        empty={queue.data.length === 0 ? 'Nobody is waiting.' : undefined}
      >
        {queue.data.map((q, i) => (
          <ListRow key={q.id} className={`!py-2 ${drag ? '![content-visibility:visible]' : ''}`}>
            <div
              data-queue-row={q.id}
              style={rowStyle(q.id, i)}
              className={`relative flex items-center gap-3 rounded-lg ${drag?.id === q.id ? 'bg-card' : ''}`}
            >
              {movable(q.status) && (
                <button
                  type="button"
                  aria-label={`Drag ${q.display_name} to move them`}
                  onPointerDown={(e) => pickUp(e, q)}
                  onPointerMove={carry}
                  onPointerUp={putDown}
                  onPointerCancel={putDown}
                  className={`-ml-2 grid size-11 shrink-0 touch-none select-none place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/10 ${drag?.id === q.id ? 'cursor-grabbing text-foreground' : 'cursor-grab'}`}
                >
                  <DotsSixVertical size={22} aria-hidden="true" />
                </button>
              )}
              <span className="w-5 shrink-0 text-center text-sm font-semibold tabular-nums text-muted-foreground">{q.queue_position ?? i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{q.display_name}</p>
                <p className="text-xs text-[var(--text-faint)]">
                  {q.fingerprint_id ? `Fingerprint ID ${q.fingerprint_id}` : 'ID given at the reader'}{q.status !== 'QUEUED' && q.device_name ? ` · ${q.device_name}` : ''}
                </p>
              </div>
              <span className={`${pill} hidden bg-secondary sm:inline`}>{QUEUE_STATUS[q.status] ?? q.status}</span>
              <RowMenu label={`More for ${q.display_name}`} note={QUEUE_STATUS[q.status] ?? q.status}>
                {(close) => (
                  <>
                    {movable(q.status) && (
                      <>
                        {rank(q) > 1 && <MenuItem onClick={() => { close(); move.mutate({ id: q.id, position: 1 }) }}>Move to the top</MenuItem>}
                        {rank(q) > 1 && <MenuItem onClick={() => { close(); move.mutate({ id: q.id, position: rank(q) - 1 }) }}>Move up one</MenuItem>}
                        {rank(q) < groupSize(q) && <MenuItem onClick={() => { close(); move.mutate({ id: q.id, position: rank(q) + 1 }) }}>Move down one</MenuItem>}
                        {rank(q) < groupSize(q) && <MenuItem onClick={() => { close(); move.mutate({ id: q.id, position: 999 }) }}>Move to the bottom</MenuItem>}
                      </>
                    )}
                    <MenuItem danger disabled={cancel.isPending} onClick={() => { close(); setDropQ({ id: q.id, name: q.display_name }) }}>
                      Take off the list
                    </MenuItem>
                  </>
                )}
              </RowMenu>
            </div>
          </ListRow>
        ))}
      </ListCard>
      {cancel.isError && <p role="alert" className="text-sm text-[var(--danger)]">{serverMessage(cancel.error, "Couldn't cancel. Try again.")}</p>}
      {move.isError && <p role="alert" className="text-sm text-[var(--danger)]">{serverMessage(move.error, "Couldn't move. Try again.")}</p>}
    </div>
  )
}

const mapSchema = z.object({
  deviceId: z.string().min(1, 'Choose a reader'),
  identifier: z.string().trim().regex(/^0*([1-9][0-9]{0,2})$/, 'Enter a number from 1 to 999'),
  memberId: z.string().min(1, 'Choose a member'),
})
type MapValues = z.infer<typeof mapSchema>

function LinkForm({ onDone }: { onDone: () => void }) {
  const devices = useDevices()
  const members = useMembers()
  const directory = useDirectory()
  const setMapping = useSetMapping()
  const only = devices.data?.length === 1 ? devices.data[0].id : ''
  const { register, handleSubmit, reset, formState } = useForm<MapValues>({ resolver: zodResolver(mapSchema), defaultValues: { deviceId: only } })
  const activeMembers = (members.data ?? []).filter((m) => m.status === 'ACTIVE')
  return (
    <form
      onSubmit={handleSubmit((v) => setMapping.mutate(v, { onSuccess: () => { reset({ deviceId: v.deviceId, identifier: '', memberId: '' }); onDone() } }))}
      className={`${formCard} flex flex-col gap-3`}
      noValidate
    >
      <h2 className="text-lg font-extrabold leading-none">Link a fingerprint</h2>
      <SelectField label="Reader" error={formState.errors.deviceId?.message} {...register('deviceId')}>
        <option value="">Choose…</option>
        {(devices.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.device_name}</option>)}
      </SelectField>
      <Field label="Fingerprint ID on the reader (1 to 999)" inputMode="numeric" autoComplete="off" error={formState.errors.identifier?.message} {...register('identifier')} />
      <SelectField label="Member" error={formState.errors.memberId?.message} {...register('memberId')}>
        <option value="">Choose…</option>
        {activeMembers.map((m) => {
          const p = directory.data?.get(m.user_id)
          return <option key={m.user_id} value={m.user_id}>{p?.full_name ?? p?.email ?? m.user_id}</option>
        })}
      </SelectField>
      {setMapping.isError && <p role="alert" className="text-sm text-[var(--danger)]">{serverMessage(setMapping.error, "Couldn't save the link. Try again.")}</p>}
      <div className={buttonRow}>
        <button type="submit" disabled={setMapping.isPending} className={primaryBtn}>{setMapping.isPending ? <><Spinner />Saving…</> : 'Link fingerprint'}</button>
        <button type="button" onClick={onDone} className={btn('quiet', 'lg')}>Cancel</button>
      </div>
    </form>
  )
}

function Linked() {
  const mappings = useDeviceMappings()
  const revoke = useRevokeMapping()
  const [unlink, setUnlink] = useState<{ id: string; ident: string; name: string } | null>(null)
  const [adding, setAdding] = useState(false)
  const [q, setQ] = useState('')
  const active = useMemo(() => (mappings.data ?? []).filter((m) => m.is_active), [mappings.data])
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return needle ? active.filter((m) => `${m.member_name ?? ''} ${m.member_email ?? ''} ${m.device_member_identifier}`.toLowerCase().includes(needle)) : active
  }, [active, q])
  if (mappings.isPending) return <ListSkeleton />
  if (mappings.isError) return <p role="alert" className="text-sm">Couldn't load the linked fingerprints</p>
  return (
    <div className="flex flex-col gap-4">
      <ConfirmSheet open={!!unlink} title={`Unlink fingerprint ${unlink?.ident ?? ''}?`} body={`Taps from ${unlink?.name ?? 'this person'} stop working until it is linked again.`} confirmLabel="Unlink fingerprint" danger pending={revoke.isPending} onConfirm={() => { if (unlink) revoke.mutate(unlink.id); setUnlink(null) }} onClose={() => setUnlink(null)} />
      <SearchField value={q} onChange={setQ} label="Search name or ID" className="w-full lg:ml-auto lg:max-w-xs" />
      {adding && <OpensHere title="Link a fingerprint" onClose={() => setAdding(false)}><LinkForm onDone={() => setAdding(false)} /></OpensHere>}
      <ListCard
        title="Linked fingerprints"
        subtitle={`${active.length} linked`}
        actions={
          <>
            {active.length > 0 && (
              <CsvIconAction onClick={() => downloadCsv('linked-fingerprints.csv', [['Fingerprint ID', 'Name', 'Reader'], ...shown.map((m) => [m.device_member_identifier, m.member_name ?? m.member_email ?? '', m.device_name])])} />
            )}
            {!adding && <AddAction label="Link a fingerprint" onClick={() => setAdding(true)} />}
          </>
        }
        empty={active.length === 0 ? 'No fingerprints linked yet' : shown.length === 0 ? 'No match' : undefined}
      >
        {shown.map((m) => {
          const name = m.member_name ?? m.member_email ?? 'Member'
          return (
            <ListRow key={m.id} className="!py-2">
              <div className="flex items-center gap-3">
                <span className="w-10 shrink-0 text-center font-dot text-xl leading-none tabular-nums">{m.device_member_identifier}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{name}</p>
                  <p className="truncate text-xs text-[var(--text-faint)]">{m.device_name}</p>
                </div>
                <RowMenu label={`More for ${name}`}>
                  {(close) => <MenuItem danger disabled={revoke.isPending} onClick={() => { close(); setUnlink({ id: m.id, ident: m.device_member_identifier, name }) }}>Unlink fingerprint</MenuItem>}
                </RowMenu>
              </div>
            </ListRow>
          )
        })}
      </ListCard>
    </div>
  )
}

function Settings() {
  const settings = useDeviceSettings()
  const set = useSetEnforcement()
  const [askOn, setAskOn] = useState(false)
  if (settings.isPending) return <ListSkeleton rows={1} />
  if (settings.isError) return <p role="alert" className="text-sm">Couldn't load the door rule</p>
  const { enforce_membership_expiry: on, linked_without_active_membership: without, linked_people: linked } = settings.data
  return (
    <div className="flex flex-col gap-3">
      <ConfirmSheet open={askOn} title="Turn on the door rule?" body={`${without} of ${linked} linked people have no active plan today. They will not get in.`} confirmLabel="Turn on" pending={set.isPending} onConfirm={() => { set.mutate(true); setAskOn(false) }} onClose={() => setAskOn(false)} />
      <div className={`${formCard} flex items-center justify-between gap-4`}>
        <div className="min-w-0">
          <p className="text-lg font-extrabold leading-tight">Stop expired memberships at the door</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {on ? 'On: people with no active plan cannot get in. Leaving always works.' : 'Off: every linked member and trainer can get in.'}
          </p>
        </div>
        <Switch
          on={on}
          label={`Stop expired memberships at the door is ${on ? 'on' : 'off'}`}
          disabled={set.isPending}
          onChange={(next) => {
            if (next && without > 0) { setAskOn(true); return }
            set.mutate(next)
          }}
        />
      </div>
      {without > 0 && (
        <p className="rounded-[var(--radius-lg)] bg-tile-sand p-4 text-sm text-tile-sand-fg">
          {without} linked {without === 1 ? 'person has' : 'people have'} no active plan{on ? ' and are stopped at the door.' : ' and would be stopped at the door.'}
        </p>
      )}
      {set.isError && <p role="alert" className="text-sm text-[var(--danger)]">{serverMessage(set.error, "Couldn't save. Only the owner can change this.")}</p>}
      <MultipleEntries />
    </div>
  )
}

// get_/set_multiple_entries come from migration 20261122100000; until database.types.ts is regenerated
// (`supabase gen types`), call them through this narrow untyped wrapper.
const rpc = (fn: string, args?: Record<string, unknown>) =>
  (supabase.rpc.bind(supabase) as unknown as (f: string, a?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>)(fn, args)

/** Owner switch sent to every reader as "multi": 1 lets a person in again the same day, 0 allows one visit a day. */
function MultipleEntries() {
  const queryClient = useQueryClient()
  const current = useQuery({
    queryKey: ['owner', 'multiple-entries'],
    queryFn: async () => {
      const { data, error } = await rpc('get_multiple_entries')
      if (error) throw error
      return data !== false
    },
  })
  const set = useMutation({
    mutationFn: async (allowed: boolean) => {
      const { error } = await rpc('set_multiple_entries', { p_allowed: allowed })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['owner', 'multiple-entries'] }),
  })
  if (current.isPending) return <ListSkeleton rows={1} />
  const on = current.data ?? true
  return (
    <>
      <div className={`${formCard} flex items-center justify-between gap-4`}>
        <div className="min-w-0">
          <p className="text-lg font-extrabold leading-tight">More than one visit a day</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {on ? 'On: people can come back the same day.' : 'Off: one visit a day. A second entry the same day is refused.'}
          </p>
        </div>
        <Switch on={on} label={`More than one visit a day is ${on ? 'on' : 'off'}`} disabled={set.isPending} onChange={(next) => set.mutate(next)} />
      </div>
      {set.isError && <p role="alert" className="text-sm text-[var(--danger)]">{serverMessage(set.error, "Couldn't save. Only the owner can change this.")}</p>}
    </>
  )
}

type Section = 'readers' | 'waiting' | 'linked' | 'settings'

export default function OwnerDevicesPage() {
  const [params, setParams] = useSearchParams()
  const desk = useLocation().pathname.startsWith('/reception')
  const devices = useDevices()
  const queue = useEnrollmentQueue()
  const mappings = useDeviceMappings()
  const tabs: { id: Section; label: string; count?: number }[] = [
    { id: 'waiting', label: 'Waiting', count: queue.data?.length },
    { id: 'linked', label: 'Linked fingerprints', count: mappings.data?.filter((m) => m.is_active).length },
    ...(desk ? [] : [{ id: 'readers' as const, label: 'Readers' }, { id: 'settings' as const, label: 'Settings' }]),
  ]
  const fallback: Section = desk ? 'waiting' : 'readers'
  const section = (tabs.some((t) => t.id === params.get('section')) ? params.get('section') : fallback) as Section
  // A fragment, not a wrapper: the layout pads only the title row to clear the bell; a wrapper would pad the whole page.
  return (
    <>
      <h1 className="text-4xl font-black">Fingerprint readers</h1>
      <div className="mt-4">
        {devices.data?.filter((d) => d.status !== 'REVOKED').length === 0 ? (desk ? (
          <p className="text-sm text-muted-foreground">No fingerprint reader is set up yet. The owner adds readers.</p>
        ) : (
          <EmptyAdd label="Add your first reader" onClick={() => setParams({ section: 'readers', add: '1' }, { replace: true })} />
        )) : (
          <DoorStatus onWaiting={() => setParams({ section: 'waiting' }, { replace: true })} />
        )}
      </div>
      <div className="mt-4">
        <FilterTabs label="Sections" value={section} onChange={(s) => setParams(s === fallback ? {} : { section: s }, { replace: true })} tabs={tabs} />
      </div>
      <div className="mt-4">
        {section === 'readers' && <Readers />}
        {section === 'waiting' && <Waiting />}
        {section === 'linked' && <Linked />}
        {section === 'settings' && <Settings />}
      </div>
    </>
  )
}
