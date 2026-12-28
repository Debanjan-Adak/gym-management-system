import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { SearchField, STICKY_PAGE } from '@/components/shared/SearchField'
import { Sheet } from '@/components/shared/Sheet'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { CaretDown, DotsSixVertical, Fingerprint, Plus } from '@phosphor-icons/react'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate, useSearchParams, useLocation } from 'react-router'
import { z } from 'zod'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Field, primaryBtn, SelectField, buttonRow } from '@/components/shared/Field'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CsvIconAction } from '@/components/shared/ListToolbar'
import type { LevelKey } from '@/lib/occupancy'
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
import { btn, tagCls, type Tone } from '@/components/shared/styles'
import { useWide } from './MemberPanel'
import { CELL, HEAD_ROW, TABLE_CARD } from './table-parts'

type Device = NonNullable<ReturnType<typeof useDevices>['data']>[number]

/** A reader sends a heartbeat every few minutes. Green means one arrived within WORKING_MIN, red means silence for over OFFLINE_MIN. */
const WORKING_MIN = 5
const OFFLINE_MIN = 30

const span = (min: number) => (min < 1 ? 'a moment' : min < 60 ? `${min} min` : min < 1440 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} days`)

/** One answer to "is this reader working?". */
function doorHealth(d: Device, now: number): { level: LevelKey; word: string; line: string | null } {
  const silent = d.last_heartbeat_at ? Math.max(0, Math.floor((now - new Date(d.last_heartbeat_at).getTime()) / 60000)) : null
  if (d.status === 'INACTIVE') return { level: 'full', word: 'Off', line: 'Turned off' }
  if (silent === null || silent > OFFLINE_MIN) return { level: 'full', word: 'Offline', line: silent === null ? 'Never connected' : `Silent for ${span(silent)}` }
  if (silent > WORKING_MIN) return { level: 'mid', word: 'Quiet', line: `Silent for ${span(silent)}` }
  return { level: 'low', word: 'Working', line: null }
}


/** The database sends plain sentences for the cases staff can fix (id taken, already in the queue). */
function serverMessage(error: unknown, fallback: string) {
  const { code, message } = (error ?? {}) as { code?: string; message?: string }
  // Only the codes our database functions raise with a sentence; a constraint of the database's own says "violates".
  return ['22023', '23505', 'P0001', 'P0002'].includes(code ?? '') && message && !/violates/i.test(message) ? message : fallback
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

function RegisterForm({ onDone, onSecret }: { onDone: () => void; onSecret: (shown: boolean) => void }) {
  const register_ = useRegisterDevice()
  const [created, setCreated] = useState<{ device_identifier: string; secret: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const { register, handleSubmit, reset, formState } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) })

  if (created) {
    return (
      <div role="status" className="rounded-[var(--radius-lg)] border-2 border-dashed border-[var(--border-strong)] bg-tile-sand p-4 text-tile-sand-fg">
        <p className="font-semibold">Secret for {created.device_identifier}</p>
        <p className="mt-1 text-base">Shown once. Copy it now.</p>
        <p className="mt-2 break-all rounded-md bg-black/10 p-2 font-mono text-xs">{created.secret}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className="h-11 rounded-full bg-black px-4 text-base font-semibold text-white"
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
      onSubmit={handleSubmit((v) => register_.mutate(v, { onSuccess: (d) => { setCreated(d); onSecret(true); reset() } }))}
      className="flex flex-col gap-4"
      noValidate
    >
      <Field label="Reader ID (the reader uses this)" autoCapitalize="none" error={formState.errors.identifier?.message} {...register('identifier')} />
      <Field label="Name (for you)" error={formState.errors.name?.message} {...register('name')} />
      {register_.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn't add the reader. That ID may already be in use.</p>}
      <div className={buttonRow}>
        <button type="submit" disabled={register_.isPending} className={primaryBtn}>{register_.isPending ? <><Spinner />Adding…</> : 'Add reader'}</button>
        <button type="button" onClick={onDone} className={btn('quiet', 'lg')}>Cancel</button>
      </div>
    </form>
  )
}


const HEALTH_TONE: Partial<Record<LevelKey, Tone>> = { low: 'good', mid: 'warn', full: 'bad' }

/** One reader: whether it works, its last tap and today's refusals. The owner also turns it on or off and revokes it from the menu. */
function ReaderRow({ d, desk, lastTap, refused }: { d: Device; desk: boolean; lastTap: string | null; refused: number }) {
  const now = useNow(30_000)
  const health = doorHealth(d, now)
  const navigate = useNavigate()
  const setStatus = useSetDeviceStatus()
  const [asking, setAsking] = useState(false)
  const [askRevoke, setAskRevoke] = useState(false)
  const revoked = d.status === 'REVOKED'
  const on = d.status === 'ACTIVE'
  const signal = health.line ?? (lastTap ? `Tap ${span(Math.max(0, Math.floor((now - new Date(lastTap).getTime()) / 60000)))} ago` : 'No taps today')
  const status: { label: string; tone: Tone } = revoked ? { label: 'Revoked', tone: 'neutral' }
    : d.status === 'INACTIVE' ? { label: 'Off', tone: 'neutral' }
    : { label: health.word, tone: HEALTH_TONE[health.level] ?? 'neutral' }
  return (
    <>
      <Row
        icon={Fingerprint}
        title={d.device_name}
        line={revoked ? (d.last_heartbeat_at ? `Last seen ${formatAgo(d.last_heartbeat_at)}` : 'Never connected') : refused ? `${refused} refused today` : signal}
        status={status}
        menu={!desk && !revoked ? (
          <RowMenu label={`More for ${d.device_name}`} note={`Reader ID ${d.device_identifier}`}>
            {(close) => (
              <>
                <MenuItem onClick={() => { close(); navigate('/owner/attendance?tab=log&range=today&result=rejected') }}>Refused today: {refused}</MenuItem>
                <MenuItem disabled={setStatus.isPending} onClick={() => { close(); if (on) setAsking(true); else setStatus.mutate({ deviceId: d.id, status: 'ACTIVE' }) }}>{on ? 'Turn off' : 'Turn on'}</MenuItem>
                <MenuItem danger onClick={() => { close(); setAskRevoke(true) }}>Revoke reader</MenuItem>
              </>
            )}
          </RowMenu>
        ) : undefined}
      />
      <ConfirmSheet open={asking} title={`Turn off ${d.device_name}?`} body="Taps will be refused." confirmLabel="Turn off" pending={setStatus.isPending} onConfirm={() => { setAsking(false); setStatus.mutate({ deviceId: d.id, status: 'INACTIVE' }) }} onClose={() => setAsking(false)} />
      <ConfirmSheet open={askRevoke} title={`Revoke ${d.device_name}?`} body="This is permanent. It can’t be turned on again." confirmLabel="Revoke reader" danger pending={setStatus.isPending} onConfirm={() => { setStatus.mutate({ deviceId: d.id, status: 'REVOKED' }); setAskRevoke(false) }} onClose={() => setAskRevoke(false)} />
      {setStatus.isError && <li role="alert" className="text-base text-[var(--danger)]">{serverMessage(setStatus.error, "Couldn't change the reader. Only the owner can do this.")}</li>}
    </>
  )
}

function Readers({ desk }: { desk: boolean }) {
  const devices = useDevices()
  const today = todayIst()
  const log = useEventLogRange(today, today, 500)
  const [params] = useSearchParams()
  const [adding, setAdding] = useState(!desk && params.get('add') === '1')
  // The secret is shown once: while it is up, only "I have saved it" closes the window.
  const [secret, setSecret] = useState(false)
  const [showRevoked, setShowRevoked] = useState(false)
  if (devices.isPending) return <RowGroup title="Readers" loading skeletonRows={2} />
  if (devices.isLoadingError) return <p role="alert" className="text-base">Couldn't load the readers</p>
  const live = devices.data.filter((d) => d.status !== 'REVOKED')
  const revoked = devices.data.filter((d) => d.status === 'REVOKED')
  const row = (d: Device) => {
    const mine = (log.data ?? []).filter((e) => e.device_name === d.device_name)
    const lastTap = mine.reduce<string | null>((a, e) => (!a || e.device_timestamp > a ? e.device_timestamp : a), null)
    return <ReaderRow key={d.id} d={d} desk={desk} lastTap={lastTap} refused={mine.filter((e) => e.processing_status === 'REJECTED').length} />
  }
  const done = () => { setSecret(false); setAdding(false) }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Sheet open={adding} onClose={() => { if (!secret) done() }} title="Add a reader"><RegisterForm onDone={done} onSecret={setSecret} /></Sheet>
      <RowGroup title="Readers" count={live.length} action={desk ? undefined : { label: 'Add a reader', Icon: Plus, onClick: () => setAdding(true) }} empty={desk ? 'No reader yet. The owner adds readers.' : 'No readers yet'}>
        {live.map(row)}
      </RowGroup>
      {!desk && revoked.length > 0 && (
        <>
          <button type="button" aria-expanded={showRevoked} onClick={() => setShowRevoked((s) => !s)} className={btn('quiet', 'md', 'self-start')}>
            Revoked ({revoked.length})
            <CaretDown size={16} aria-hidden="true" className={showRevoked ? 'rotate-180' : ''} />
          </button>
          {showRevoked && <ul className="flex flex-col gap-2">{revoked.map(row)}</ul>}
        </>
      )}
    </div>
  )
}

type Drag = { id: string; ids: string[]; tops: number[]; h: number; from: number; to: number; dy: number; settling: boolean; still: boolean }
const QUEUE_STATUS: Record<string, string> = { QUEUED: 'Waiting', CLAIMED: 'At reader', ENROLLED: 'Saved' }
const QUEUE_TONE: Record<string, Tone> = { QUEUED: 'warn', CLAIMED: 'info', ENROLLED: 'good' }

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

  if (queue.isPending) return <RowGroup title="Waiting to register" loading skeletonRows={2} />
  if (queue.isLoadingError) return <p role="alert" className="text-base">Couldn't load the waiting list</p>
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
    <div className="flex min-w-0 flex-col gap-2">
      <ConfirmSheet open={!!dropQ} title={`Take ${dropQ?.name ?? ''} off the list?`} confirmLabel="Take off the list" danger pending={cancel.isPending} onConfirm={() => { if (dropQ) cancel.mutate(dropQ.id); setDropQ(null) }} onClose={() => setDropQ(null)} />
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add to the queue">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (person) enqueue.mutate(person, { onSuccess: () => { setPerson(''); setAdding(false) } })
          }}
        >
          <SelectField label="Member (new or lost fingerprint)" value={person} onChange={(e) => setPerson(e.target.value)}>
            <option value="">Choose…</option>
            {people.map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}
          </SelectField>
          <p className="text-base text-muted-foreground">Press REGISTER on the reader for the next person.</p>
          {enqueue.isError && <p role="alert" className="text-base text-[var(--danger)]">{serverMessage(enqueue.error, "Couldn't add. Try again.")}</p>}
          <div className={buttonRow}>
            <button type="submit" disabled={!person || enqueue.isPending} className={primaryBtn}>{enqueue.isPending ? <><Spinner />Adding…</> : 'Add to list'}</button>
            <button type="button" onClick={() => setAdding(false)} className={btn('quiet', 'lg')}>Cancel</button>
          </div>
        </form>
      </Sheet>
      <RowGroup
        title="Waiting to register"
        count={queue.data.length}
        action={{ label: 'Add a member to the list', Icon: Plus, onClick: () => setAdding(true) }}
        empty="Nobody is waiting."
      >
        {queue.data.map((q, i) => (
          <li key={q.id}>
            <div
              data-queue-row={q.id}
              style={rowStyle(q.id, i)}
              className="kit-tone-ink kit-card relative flex min-h-[4.5rem] items-center gap-3 rounded-[var(--radius-md)] py-3 pl-4 pr-2"
            >
              {movable(q.status) && (
                <button
                  type="button"
                  aria-label={`Drag ${q.display_name} to move them`}
                  onPointerDown={(e) => pickUp(e, q)}
                  onPointerMove={carry}
                  onPointerUp={putDown}
                  onPointerCancel={putDown}
                  className={`-ml-3 grid size-11 shrink-0 touch-none select-none place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/10 ${drag?.id === q.id ? 'cursor-grabbing text-foreground' : 'cursor-grab'}`}
                >
                  <DotsSixVertical size={24} weight="bold" aria-hidden="true" />
                </button>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-bold leading-6">{q.display_name}</p>
                <p className="kit-note truncate text-base leading-6">
                  {q.fingerprint_id ? `ID ${q.fingerprint_id}` : 'New ID'}{q.status !== 'QUEUED' && q.device_name ? `, ${q.device_name}` : ''}
                </p>
              </div>
              <span className={tagCls(QUEUE_TONE[q.status])}>{QUEUE_STATUS[q.status] ?? q.status}</span>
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
          </li>
        ))}
      </RowGroup>
      {cancel.isError && <p role="alert" className="text-base text-[var(--danger)]">{serverMessage(cancel.error, "Couldn't cancel. Try again.")}</p>}
      {move.isError && <p role="alert" className="text-base text-[var(--danger)]">{serverMessage(move.error, "Couldn't move. Try again.")}</p>}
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
      className="flex flex-col gap-4"
      noValidate
    >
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
      {setMapping.isError && <p role="alert" className="text-base text-[var(--danger)]">{serverMessage(setMapping.error, "Couldn't save the link. Try again.")}</p>}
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
  const paged = usePaged(shown)
  const wide = useWide()
  if (mappings.isPending) return <RowGroup title="Linked fingerprints" loading />
  if (mappings.isLoadingError) return <p role="alert" className="text-base">Couldn't load the linked fingerprints</p>
  const nameOf = (m: (typeof shown)[number]) => m.member_name ?? m.member_email ?? 'Member'
  const menu = (m: (typeof shown)[number]) => (
    <RowMenu label={`More for ${nameOf(m)}`}>
      {(close) => <MenuItem danger disabled={revoke.isPending} onClick={() => { close(); setUnlink({ id: m.id, ident: m.device_member_identifier, name: nameOf(m) }) }}>Unlink fingerprint</MenuItem>}
    </RowMenu>
  )
  const empty = active.length === 0 ? 'No fingerprints linked yet' : 'No match'
  return (
    <div className="flex flex-col gap-3">
      <ConfirmSheet open={!!unlink} title={`Unlink fingerprint ${unlink?.ident ?? ''}?`} body={`Taps from ${unlink?.name ?? 'this person'} stop working until it is linked again.`} confirmLabel="Unlink fingerprint" danger pending={revoke.isPending} onConfirm={() => { if (unlink) revoke.mutate(unlink.id); setUnlink(null) }} onClose={() => setUnlink(null)} />
      <Sheet open={adding} onClose={() => setAdding(false)} title="Link a fingerprint"><LinkForm onDone={() => setAdding(false)} /></Sheet>
      <h2 className="text-lg font-extrabold max-lg:hidden">Linked fingerprints <span className="ml-2 tabular-nums text-muted-foreground">{active.length}</span></h2>
      <div className={`${STICKY_PAGE} -my-2 flex items-center gap-2`}>
        <SearchField value={q} onChange={setQ} label="Search name or ID" className="min-w-0 max-lg:flex-1 lg:mr-auto lg:w-80" />
        {active.length > 0 && (
          <CsvIconAction phone onClick={() => downloadCsv('linked-fingerprints.csv', [['Fingerprint ID', 'Name', 'Reader'], ...shown.map((m) => [m.device_member_identifier, m.member_name ?? m.member_email ?? '', m.device_name])])} />
        )}
        {wide
          ? <button type="button" onClick={() => setAdding(true)} className={btn('primary', 'lg')}><Plus weight="bold" aria-hidden="true" />Link fingerprint</button>
          : <button type="button" aria-label="Link a fingerprint" onClick={() => setAdding(true)} className={btn('primary', 'lg', 'size-12 !px-0')}><Plus size={24} weight="bold" aria-hidden="true" /></button>}
      </div>
      {wide ? (
        <div className={TABLE_CARD}>
          <Table className="border-spacing-y-0">
            <caption className="sr-only">Linked fingerprints</caption>
            <TableHeader>
              <TableRow className={HEAD_ROW}><TableHead className="h-11">Member</TableHead><TableHead className="h-11">Fingerprint ID</TableHead><TableHead className="h-11">Reader</TableHead><TableHead className="h-11 w-16"><span className="sr-only">Actions</span></TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {paged.rows.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className={CELL}><span className="flex min-w-0 items-center gap-3"><Avatar name={nameOf(m)} /><span className="min-w-0 truncate font-bold">{nameOf(m)}</span></span></TableCell>
                  <TableCell className={`${CELL} font-bold tabular-nums`}>{m.device_member_identifier}</TableCell>
                  <TableCell className={CELL}>{m.device_name}</TableCell>
                  <TableCell className={`${CELL} w-16 text-right`}>{menu(m)}</TableCell>
                </TableRow>
              ))}
              {shown.length === 0 && <TableRow><TableCell colSpan={4} className="h-24 bg-transparent text-center text-muted-foreground">{empty}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
      ) : shown.length === 0 ? (
        <p className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4 text-base">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {paged.rows.map((m) => <Row key={m.id} avatar={<Avatar name={nameOf(m)} />} title={nameOf(m)} line={`ID ${m.device_member_identifier}, ${m.device_name}`} menu={menu(m)} />)}
        </ul>
      )}
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </div>
  )
}

function Settings() {
  const settings = useDeviceSettings()
  const set = useSetEnforcement()
  const [askOn, setAskOn] = useState(false)
  if (settings.isPending) return <ListSkeleton rows={2} />
  if (settings.isLoadingError) return <p role="alert" className="text-base">Couldn't load the door rule</p>
  const { enforce_membership_expiry: on, linked_without_active_membership: without, linked_people: linked } = settings.data
  return (
    <section aria-labelledby="door-rules" className="flex flex-col lg:max-w-2xl">
      <h2 id="door-rules" className="flex min-h-12 items-center text-lg font-extrabold">Door rules</h2>
      <ConfirmSheet open={askOn} title="Turn on the door rule?" body={`${without} of ${linked} linked people have no active plan today. They will not get in.`} confirmLabel="Turn on" pending={set.isPending} onConfirm={() => { set.mutate(true); setAskOn(false) }} onClose={() => setAskOn(false)} />
      <div className="kit-tone-ink kit-card mt-2 flex flex-col divide-y divide-foreground/10 rounded-[var(--radius-lg)] px-4">
        <div className="flex items-center justify-between gap-4 py-4">
          <div className="min-w-0">
            <p className="text-base font-bold leading-6">Stop expired memberships at the door</p>
            {without > 0 && <p className="kit-note text-base leading-6">{without} with no active plan</p>}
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
        <MultipleEntries />
      </div>
      {set.isError && <p role="alert" className="mt-2 text-base text-[var(--danger)]">{serverMessage(set.error, "Couldn't save. Only the owner can change this.")}</p>}
    </section>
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
  if (current.isPending) return <div className="py-4"><ListSkeleton rows={1} /></div>
  const on = current.data ?? true
  return (
    <div className="py-4">
      <div className="flex items-center justify-between gap-4">
        <p className="min-w-0 text-base font-bold leading-6">More than one visit a day</p>
        <Switch on={on} label={`More than one visit a day is ${on ? 'on' : 'off'}`} disabled={set.isPending} onChange={(next) => set.mutate(next)} />
      </div>
      {set.isError && <p role="alert" className="mt-2 text-base text-[var(--danger)]">{serverMessage(set.error, "Couldn't save. Only the owner can change this.")}</p>}
    </div>
  )
}

type Section = 'linked' | 'settings'

export default function OwnerDevicesPage() {
  const [params, setParams] = useSearchParams()
  const desk = useLocation().pathname.startsWith('/reception')
  const mappings = useDeviceMappings()
  const tabs: { id: Section; label: string; count?: number }[] = [
    { id: 'linked', label: 'Linked', count: mappings.data?.filter((m) => m.is_active).length },
    { id: 'settings', label: 'Settings' },
  ]
  const section: Section = !desk && params.get('section') === 'settings' ? 'settings' : 'linked'
  return (
    <>
      <PageHead title="Fingerprint readers" />
      {/* People waiting come first: they need action. */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
        <Waiting />
        <Readers desk={desk} />
      </div>
      {!desk && (
        <div className="mt-6">
          <FilterTabs label="Sections" value={section} onChange={(s) => setParams(s === 'linked' ? {} : { section: s }, { replace: true })} tabs={tabs} />
        </div>
      )}
      <div className={desk ? 'mt-6' : 'mt-4'}>{section === 'settings' ? <Settings /> : <Linked />}</div>
    </>
  )
}
