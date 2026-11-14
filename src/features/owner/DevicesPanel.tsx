import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Field, primaryBtn, SelectField } from '@/components/shared/Field'
import { formatDateTime } from '@/lib/format'
import {
  useDeviceMappings, useDevices, useDirectory, useMembers, useRegisterDevice, useRevokeMapping, useSetMapping,
} from './api'

const card = 'rounded-[var(--radius-lg)] border bg-card p-4'
const baseUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`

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
      <h3 id="register-device" className="text-lg font-extrabold">Register a device</h3>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-3 flex flex-col gap-3" noValidate>
        <Field label="Device ID (used by the device)" autoCapitalize="none" error={formState.errors.identifier?.message} {...register('identifier')} />
        <Field label="Name (for you)" error={formState.errors.name?.message} {...register('name')} />
        {register_.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't register the device. That ID may already be in use.</p>}
        <button type="submit" disabled={register_.isPending} className={primaryBtn}>{register_.isPending ? 'Registering…' : 'Register device'}</button>
      </form>

      {created && (
        <div role="status" className="mt-4 rounded-[var(--radius-lg)] bg-tile-sand p-4 text-tile-sand-fg">
          <p className="font-semibold">Device secret for {created.device_identifier}</p>
          <p className="mt-1 text-sm">Copy it now and give it to whoever configures the device. It is shown only once and cannot be recovered.</p>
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
  identifier: z.string().trim().min(1, 'Enter the fingerprint ID from the device').max(100),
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
      <h3 id="link-fingerprints" className="text-lg font-extrabold">Link fingerprints to members</h3>
      <p className="mt-1 text-xs text-muted-foreground">Enter the ID the device reports for a person's fingerprint, then choose the member. Only this ID is stored, never the fingerprint.</p>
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
        <Field label="Fingerprint ID on the device" autoCapitalize="none" error={formState.errors.identifier?.message} {...register('identifier')} />
        <SelectField label="Member" error={formState.errors.memberId?.message} {...register('memberId')}>
          <option value="">Choose…</option>
          {activeMembers.map((m) => {
            const p = directory.data?.get(m.user_id)
            return <option key={m.user_id} value={m.user_id}>{p?.full_name ?? p?.email ?? m.user_id}</option>
          })}
        </SelectField>
        {setMapping.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save the link. Please try again.</p>}
        <button type="submit" disabled={setMapping.isPending} className={primaryBtn}>{setMapping.isPending ? 'Saving…' : 'Link fingerprint'}</button>
      </form>

      <ul className="mt-4 flex flex-col gap-2">
        {(mappings.data ?? []).filter((m) => m.is_active).map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 rounded-md border p-3 text-sm">
            <span className="min-w-0 truncate">
              <span className="font-semibold">{m.device_member_identifier}</span> → {m.member_name ?? m.member_email} <span className="text-xs text-muted-foreground">({m.device_name})</span>
            </span>
            <button type="button" disabled={revoke.isPending} onClick={() => revoke.mutate(m.id)} className="shrink-0 rounded-full border px-4 text-xs">Remove</button>
          </li>
        ))}
        {mappings.data && mappings.data.filter((m) => m.is_active).length === 0 && <li className="text-sm text-muted-foreground">No fingerprints linked yet.</li>}
      </ul>
    </section>
  )
}

export function DevicesPanel() {
  const devices = useDevices()
  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="devices-heading">
        <h3 id="devices-heading" className="mb-2 text-lg font-extrabold">Devices</h3>
        {devices.isPending ? (
          <div className="h-16 animate-pulse rounded-[var(--radius-lg)] bg-card" aria-busy="true" />
        ) : devices.isError ? (
          <p role="alert" className="text-sm">Couldn't load devices.</p>
        ) : devices.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">No devices registered yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {devices.data.map((d) => (
              <li key={d.id} className={card}>
                <div className="flex items-start justify-between gap-3">
                  <p className="font-semibold">{d.device_name}</p>
                  <span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs">{d.status.toLowerCase()}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  ID {d.device_identifier} · {d.last_heartbeat_at ? `last seen ${formatDateTime(d.last_heartbeat_at)}` : 'never connected'} · last event #{d.last_sequence_number}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <RegisterDevice />
      <Mappings />

      <section className={card} aria-labelledby="device-api">
        <h3 id="device-api" className="text-lg font-extrabold">For the device developer</h3>
        <p className="mt-2 text-xs text-muted-foreground">POST JSON to this address with the headers x-device-id and x-device-secret:</p>
        <p className="mt-2 break-all rounded-md bg-secondary p-2 font-mono text-xs">{baseUrl}/hardware-attendance-events</p>
        <pre className="mt-2 overflow-x-auto rounded-md bg-secondary p-2 font-mono text-xs">{`{ "user_id": "12" }`}</pre>
        <p className="mt-2 text-xs text-muted-foreground">
          That is all the device needs to send. The first tap of a person is their IN and the next tap is their OUT. Members who forget to tap out are
          signed out automatically after 12 hours; trainers are not. Optional extras: "timestamp" (ISO time with time zone, or Unix seconds) so a re-sent
          tap is recognised, and "event_type" ("ENTRY" or "EXIT") to force a direction.
        </p>
        <p className="mt-2 text-xs text-muted-foreground">Heartbeat: POST (no body needed) to {baseUrl}/hardware-device-heartbeat with the same headers. To rehearse without the hardware, run scripts/esp32-mock.mjs. A second tap by the same person within 10 seconds is ignored.</p>
      </section>
    </div>
  )
}
