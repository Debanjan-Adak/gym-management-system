import { zodResolver } from '@hookform/resolvers/zod'
import { ListCard, ListRow, RowHead } from '@/components/shared/ListCard'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Field, primaryBtn, SelectField } from '@/components/shared/Field'
import { formatDateTime } from '@/lib/format'
import {
  useDeviceMappings, useDevices, useDirectory, useMembers, useRegisterDevice, useRevokeMapping, useSetMapping, useStaff,
} from './api'
import { useCancelEnrollment, useDeviceSettings, useEnqueueMember, useEnrollmentQueue, useSetDeviceStatus, useSetEnforcement } from './devices-api'

const card = 'rounded-[var(--radius-lg)] border bg-card p-4'

const registerSchema = z.object({
  identifier: z.string().trim().regex(/^[A-Za-z0-9._-]{3,64}$/, '3 to 64 letters, digits, dot, dash or underscore'),
  name: z.string().trim().min(2, 'Add a name').max(80, 'Keep it under 80 characters'),
})
type RegisterValues = z.infer<typeof registerSchema>

function RegisterDevice() {
  const register_ = useRegisterDevice()
  const [created, setCreated] = useState<{ device_identifier: string; secret: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const { register, handleSubmit, reset, formState } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) })

  const onSubmit = (v: RegisterValues) =>
    register_.mutate(v, {
      onSuccess: (d) => {
        setCreated(d)
        reset()
      },
    })

  return (
    <section className={card} aria-labelledby="register-device">
      <h3 id="register-device" className="text-lg font-bold">Register a device</h3>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-3 flex flex-col gap-3" noValidate>
        <Field label="Device ID (used by the device)" autoCapitalize="none" error={formState.errors.identifier?.message} {...register('identifier')} />
        <Field label="Name (for you)" error={formState.errors.name?.message} {...register('name')} />
        {register_.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't register the device. That ID may already be in use.</p>}
        <button type="submit" disabled={register_.isPending} className={primaryBtn}>{register_.isPending ? 'Registering…' : 'Register device'}</button>
      </form>

      {created && (
        <div role="status" className="mt-4 rounded-[var(--radius-lg)] bg-tile-sand p-4 text-tile-sand-fg">
          <p className="font-semibold">Device secret for {created.device_identifier}</p>
          <p className="mt-1 text-sm">Shown once. Copy it now.</p>
          <p className="mt-2 break-all rounded-md bg-black/10 p-2 font-mono text-xs">{created.secret}</p>
          <button
            type="button"
            className="mt-2 rounded-full bg-black px-5 text-sm font-semibold text-white"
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
          <button type="button" className="ml-2 rounded-full border border-black px-5 text-sm font-semibold" onClick={() => setCreated(null)}>
            I have saved it
          </button>
        </div>
      )}
    </section>
  )
}

const mapSchema = z.object({
  deviceId: z.string().min(1, 'Choose a device'),
  identifier: z.string().trim().regex(/^0*([1-9][0-9]{0,2})$/, 'Enter a number from 1 to 999'),
  memberId: z.string().min(1, 'Choose a member'),
})
type MapValues = z.infer<typeof mapSchema>

function Mappings() {
  const devices = useDevices()
  const mappings = useDeviceMappings()
  const members = useMembers()
  const directory = useDirectory()
  const setMapping = useSetMapping()
  const revoke = useRevokeMapping()
  const { register, handleSubmit, reset, formState } = useForm<MapValues>({ resolver: zodResolver(mapSchema) })

  const activeMembers = (members.data ?? []).filter((m) => m.status === 'ACTIVE')

  return (
    <section className={card} aria-labelledby="link-fingerprints">
      <h3 id="link-fingerprints" className="text-lg font-bold">Link fingerprints to members</h3>
      <form
        onSubmit={handleSubmit((v) => setMapping.mutate(v, { onSuccess: () => reset({ deviceId: v.deviceId, identifier: '', memberId: '' }) }))}
        className="mt-3 flex flex-col gap-3"
        noValidate
      >
        <SelectField label="Device" error={formState.errors.deviceId?.message} {...register('deviceId')}>
          <option value="">Choose…</option>
          {(devices.data ?? []).map((d) => (
            <option key={d.id} value={d.id}>{d.device_name}</option>
          ))}
        </SelectField>
        <Field label="Fingerprint ID on the device (1 to 999)" inputMode="numeric" autoComplete="off" error={formState.errors.identifier?.message} {...register('identifier')} />
        <SelectField label="Member" error={formState.errors.memberId?.message} {...register('memberId')}>
          <option value="">Choose…</option>
          {activeMembers.map((m) => {
            const p = directory.data?.get(m.user_id)
            return <option key={m.user_id} value={m.user_id}>{p?.full_name ?? p?.email ?? m.user_id}</option>
          })}
        </SelectField>
        {setMapping.isError && <p role="alert" className="text-sm text-[var(--danger)]">{serverMessage(setMapping.error, "Couldn't save the link. Try again.")}</p>}
        <button type="submit" disabled={setMapping.isPending} className={primaryBtn}>{setMapping.isPending ? 'Saving…' : 'Link fingerprint'}</button>
      </form>

      <div className="mt-4">
        <ListCard empty={mappings.data && mappings.data.filter((m) => m.is_active).length === 0 ? 'No fingerprints linked yet' : undefined}>
          {(mappings.data ?? []).filter((m) => m.is_active).map((m) => (
            <ListRow key={m.id}>
              <RowHead
                title={<><span className="font-semibold tabular-nums">{m.device_member_identifier}</span> → {m.member_name ?? m.member_email}</>}
                aside={<button type="button" disabled={revoke.isPending} onClick={() => revoke.mutate(m.id)} className="h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">Remove</button>}
                sub={m.device_name}
              />
            </ListRow>
          ))}
        </ListCard>
      </div>
    </section>
  )
}

const STATUS_LABEL: Record<string, string> = { ACTIVE: 'on', INACTIVE: 'off', REVOKED: 'revoked' }
const smallBtn = 'h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50'

/** The database sends plain sentences for the cases staff can fix (id taken, already in the queue). */
function serverMessage(error: unknown, fallback: string) {
  const message = (error as { message?: string } | null)?.message
  return message && !/permission|violates|syntax|function/i.test(message) ? message : fallback
}

function DeviceActions({ id, name, status }: { id: string; name: string; status: string }) {
  const setStatus = useSetDeviceStatus()
  if (status === 'REVOKED') return <p className="mt-1 text-sm text-muted-foreground">Revoked for good. Register a new device to replace it.</p>
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <button
        type="button"
        disabled={setStatus.isPending}
        className={smallBtn}
        onClick={() => setStatus.mutate({ deviceId: id, status: status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' })}
      >
        {status === 'ACTIVE' ? 'Turn off' : 'Turn on'}
      </button>
      <button
        type="button"
        disabled={setStatus.isPending}
        className={`${smallBtn} text-[var(--danger)]`}
        onClick={() => {
          if (window.confirm(`Revoke ${name}? Its secret stops working for good. This cannot be undone.`)) {
            setStatus.mutate({ deviceId: id, status: 'REVOKED' })
          }
        }}
      >
        Revoke
      </button>
      {setStatus.isError && <p role="alert" className="w-full text-sm text-[var(--danger)]">{serverMessage(setStatus.error, "Couldn't change the device. Only the owner can do this.")}</p>}
    </div>
  )
}

function Enforcement() {
  const settings = useDeviceSettings()
  const set = useSetEnforcement()
  if (settings.isPending) return <SkeletonCard className="h-24 rounded-[var(--radius-lg)]" />
  if (settings.isError) return <p role="alert" className="text-sm">Couldn't load the door rule</p>
  const { enforce_membership_expiry: on, linked_without_active_membership: without, linked_people: linked } = settings.data
  return (
    <section className={card} aria-labelledby="door-rule">
      <label className="flex min-h-12 items-center justify-between gap-4">
        <span className="text-sm">
          <span id="door-rule" className="block text-lg font-bold">Block expired memberships at the door</span>
          <span className="mt-1 block text-muted-foreground">
            {on ? 'On: members with no active plan cannot check in. Leaving always works.' : 'Off: every linked member and trainer can check in.'}
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-checked={on}
          checked={on}
          disabled={set.isPending}
          onChange={(e) => {
            const next = e.target.checked
            if (next && without > 0 && !window.confirm(`${without} of ${linked} linked people have no active plan today. They will not get in. Turn on?`)) return
            set.mutate(next)
          }}
          className="size-6 shrink-0 accent-[var(--accent)]"
        />
      </label>
      {without > 0 && (
        <p className="mt-3 rounded-md bg-tile-sand p-3 text-sm text-tile-sand-fg">
          {without} of {linked} linked people have no active plan today{on ? ' and are blocked.' : '. If you turn this on, they will be blocked.'}
        </p>
      )}
      {set.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{serverMessage(set.error, "Couldn't save. Only the owner can change this.")}</p>}
    </section>
  )
}

const QUEUE_STATUS: Record<string, string> = { QUEUED: 'Waiting', CLAIMED: 'At the reader now', ENROLLED: 'Finger saved, account not made yet' }

function Queue() {
  const queue = useEnrollmentQueue()
  const cancel = useCancelEnrollment()
  const enqueue = useEnqueueMember()
  const members = useMembers()
  const staff = useStaff()
  const directory = useDirectory()
  const [person, setPerson] = useState('')

  const queuedIds = new Set((queue.data ?? []).map((q) => q.member_user_id).filter(Boolean))
  const people = [
    ...(members.data ?? []).filter((m) => m.status === 'ACTIVE').map((m) => m.user_id),
    ...(staff.data ?? []).filter((s) => s.role === 'TRAINER' && s.status === 'ACTIVE').map((s) => s.user_id),
  ].filter((id, i, all) => all.indexOf(id) === i && !queuedIds.has(id))
  const nameOf = (id: string) => directory.data?.get(id)?.full_name ?? directory.data?.get(id)?.email ?? 'Member'

  return (
    <section className={card} aria-labelledby="fp-queue">
      <h3 id="fp-queue" className="text-lg font-bold">Waiting for a fingerprint</h3>
      <p className="mt-1 text-sm text-muted-foreground">Approved members join this list. Press REGISTER on the reader to take the next one.</p>
      <div className="mt-3">
        {queue.isPending ? (
          <SkeletonCard className="h-16 rounded-[var(--radius-lg)]" />
        ) : queue.isError ? (
          <p role="alert" className="text-sm">Couldn't load the list</p>
        ) : (
          <ListCard empty={queue.data.length === 0 ? 'Nobody is waiting' : undefined}>
            {queue.data.map((q) => (
              <ListRow key={q.id}>
                <RowHead
                  title={<>{q.queue_position ? <span className="tabular-nums">{q.queue_position}. </span> : null}{q.display_name}</>}
                  aside={
                    <button
                      type="button"
                      disabled={cancel.isPending}
                      className={smallBtn}
                      onClick={() => window.confirm(`Take ${q.display_name} off the list?`) && cancel.mutate(q.id)}
                    >
                      Cancel
                    </button>
                  }
                  sub={`${QUEUE_STATUS[q.status] ?? q.status}${q.fingerprint_id ? ` · ID ${q.fingerprint_id}` : ' · ID given at the reader'}${q.status !== 'QUEUED' && q.device_name ? ` · ${q.device_name}` : ''}`}
                />
              </ListRow>
            ))}
          </ListCard>
        )}
        {cancel.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{serverMessage(cancel.error, "Couldn't cancel. Try again.")}</p>}
      </div>

      <form
        className="mt-4 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (person) enqueue.mutate(person, { onSuccess: () => setPerson('') })
        }}
      >
        <SelectField label="Add existing member (new or lost fingerprint)" value={person} onChange={(e) => setPerson(e.target.value)}>
          <option value="">Choose…</option>
          {people.map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}
        </SelectField>
        {enqueue.isError && <p role="alert" className="text-sm text-[var(--danger)]">{serverMessage(enqueue.error, "Couldn't add. Try again.")}</p>}
        <button type="submit" disabled={!person || enqueue.isPending} className={primaryBtn}>{enqueue.isPending ? 'Adding…' : 'Add to list'}</button>
      </form>
    </section>
  )
}

export function DevicesPanel() {
  const devices = useDevices()
  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="devices-heading">
        <h3 id="devices-heading" className="mb-2 text-lg font-bold">Devices</h3>
        {devices.isPending ? (
          <SkeletonCard className="h-16 rounded-[var(--radius-lg)]" />
        ) : devices.isError ? (
          <p role="alert" className="text-sm">Couldn't load devices</p>
        ) : devices.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">No devices registered yet.</p>
        ) : (
          <ListCard>
            {devices.data.map((d) => (
              <ListRow key={d.id}>
                <RowHead
                  title={d.device_name}
                  aside={<span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">{STATUS_LABEL[d.status] ?? d.status}</span>}
                  sub={`ID ${d.device_identifier} · ${d.last_heartbeat_at ? `last seen ${formatDateTime(d.last_heartbeat_at)}` : 'never connected'} · last event #${d.last_sequence_number}`}
                />
                <DeviceActions id={d.id} name={d.device_name} status={d.status} />
              </ListRow>
            ))}
          </ListCard>
        )}
      </section>

      <Enforcement />
      <Queue />
      <RegisterDevice />
      <Mappings />
    </div>
  )
}
