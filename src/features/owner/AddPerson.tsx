import { Barbell, Crown, Desk, User, WhatsappLogo } from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Field } from '@/components/shared/Field'
import { Sheet } from '@/components/shared/Sheet'
import { useUnsaved, Window } from '@/components/shared/Window'
import { btn } from '@/components/shared/styles'
import { appUrl } from '@/lib/app-url'
import { openWhatsApp, waHref } from '@/lib/contact'
import { callFunction } from '@/lib/supabase/functions'
import { useGymName } from '../staff/comms/useGymName'
import { openRegister } from '../staff/windows'
import { loginMessage, staffFormErrors, type StaffForm } from './add-person'

type Role = 'RECEPTIONIST' | 'OWNER'
type Reply = { success?: boolean; password?: string; error?: string }

const tile = 'kit-tone-ink kit-card kit-press flex min-h-24 flex-col items-start justify-between gap-2 rounded-[var(--radius-lg)] p-4 text-left text-base font-bold'

/** Anyone the owner can add, from one place. A member or trainer fills in their own details from a link; reception and owners get a login here.
 *  Mount it only while open: the password lives in this component's state and nowhere else. */
export function AddPersonSheet({ onClose, staff }: { onClose: () => void; /** From the staff pages: no member tile, and the window is named for the button. */ staff?: boolean }) {
  const [role, setRole] = useState<Role | null>(null)
  const byLink = (kind: 'MEMBER' | 'TRAINER') => { onClose(); openRegister(kind) }
  if (role) return <StaffLogin role={role} onClose={onClose} onBack={() => setRole(null)} />
  return (
    <Sheet open onClose={onClose} title={staff ? 'Add staff' : 'Add person'}>
      <div className={`grid gap-2 ${staff ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {!staff && <button type="button" className={tile} onClick={() => byLink('MEMBER')}><User size={32} weight="fill" aria-hidden="true" />Member</button>}
        <button type="button" className={tile} onClick={() => byLink('TRAINER')}><Barbell size={32} weight="fill" aria-hidden="true" />Trainer</button>
        <button type="button" className={tile} onClick={() => setRole('RECEPTIONIST')}><Desk size={32} weight="fill" aria-hidden="true" />Receptionist</button>
        <button type="button" className={tile} onClick={() => setRole('OWNER')}><Crown size={32} weight="fill" aria-hidden="true" />Owner</button>
      </div>
    </Sheet>
  )
}

/** Tells the window around it that something is typed. */
function Unsaved({ dirty }: { dirty: boolean }) {
  useUnsaved(dirty)
  return null
}

function StaffLogin({ role, onClose, onBack }: { role: Role; onClose: () => void; onBack: () => void }) {
  const qc = useQueryClient()
  const gym = useGymName()
  const [form, setForm] = useState<StaffForm>({ full_name: '', email: '', phone: '' })
  const [tried, setTried] = useState(false)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [password, setPassword] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [sent, setSent] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const errors = staffFormErrors(form)
  const shown = tried ? errors : {}
  const email = form.email.trim().toLowerCase()

  // Called directly, not through a mutation: a mutation's result stays in the query cache.
  const create = async () => {
    setAsking(false)
    setBusy(true)
    setError(null)
    const { data } = await callFunction<Reply>('staff-account-create', { body: { full_name: form.full_name.trim(), email, phone: form.phone.trim(), role }, asUser: true })
    setBusy(false)
    if (!data.success || !data.password) return setError(data.error ?? 'Couldn’t create the account. Try again.')
    setPassword(data.password)
    void qc.invalidateQueries({ queryKey: ['owner'] })
  }

  if (password) {
    const wa = waHref(form.phone, loginMessage({ name: form.full_name, gym, url: `${appUrl}/login`, email, password }))
    return (
      <>
      {/* Shown once: closing before it is copied or sent asks first. */}
      <Sheet open onClose={() => (copied || sent ? onClose() : setLeaving(true))} title="Login made" footer={
        <>
          <button type="button" className={btn('secondary', 'lg')} onClick={async () => {
            try { await navigator.clipboard.writeText(password); setCopied(true) } catch { setCopied(false) }
          }}><span className="grid [&>*]:col-start-1 [&>*]:row-start-1"><span className={copied ? 'invisible' : ''}>Copy password</span><span className={copied ? '' : 'invisible'}>Copied</span></span></button>
          {wa && <button type="button" className={btn('primary', 'lg')} onClick={() => { setSent(true); openWhatsApp(wa) }}><WhatsappLogo weight="fill" aria-hidden="true" />Send on WhatsApp</button>}
        </>
      }>
        <p className="text-base">{form.full_name.trim()} signs in with {email}. This password is shown only once, and they must choose their own at first sign-in.</p>
        <p className="mt-4 select-all rounded-[var(--radius-lg)] bg-[var(--surface-2)] p-4 text-center font-mono text-2xl font-bold tabular-nums">{password}</p>
      </Sheet>
      <ConfirmSheet open={leaving} title="Close without the password?" body="It cannot be shown again. Copy it or send it first." confirmLabel="Close" danger onConfirm={onClose} onClose={() => setLeaving(false)} />
      </>
    )
  }
  const field = (key: keyof StaffForm) => ({ value: form[key], error: shown[key], onChange: (e: { target: { value: string } }) => { setError(null); setForm((f) => ({ ...f, [key]: e.target.value })) } })
  const title = role === 'OWNER' ? 'Add owner' : 'Add receptionist'
  return (
    <>
      <Window open onClose={onClose} onBack={onBack} title={title}>
        <Unsaved dirty={Object.values(form).some((v) => v.trim() !== '')} />
        <form noValidate className="flex flex-col gap-6" onSubmit={(e) => {
          e.preventDefault()
          setTried(true)
          if (Object.keys(errors).length || busy) return
          if (role === 'OWNER') setAsking(true)
          else void create()
        }}>
          <Field label="Name" maxLength={100} autoComplete="off" {...field('full_name')} />
          <Field label="Email" type="email" autoComplete="off" {...field('email')} />
          <Field label="Mobile number" type="tel" inputMode="numeric" autoComplete="off" {...field('phone')} />
          {error && <p role="alert" className="text-base text-[var(--danger)]">{error}</p>}
          <button aria-busy={busy} type="submit" disabled={busy} className={btn('primary', 'cta', 'w-full')}>{busy ? 'Adding…' : title}</button>
        </form>
      </Window>
      <ConfirmSheet open={asking} title={`Make ${form.full_name.trim()} an owner?`} body="They can do everything you can, including money, staff and passwords." confirmLabel="Make owner"
        onConfirm={() => void create()} onClose={() => setAsking(false)} />
    </>
  )
}
