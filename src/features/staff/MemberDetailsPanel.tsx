import { Camera, User } from '@phosphor-icons/react'
import { useState } from 'react'
import { Field, primaryBtn } from '@/components/shared/Field'
import { OpensHere } from '@/components/shared/OpensHere'
import { normalizeIndianPhone } from '@/lib/contact'
import { formatDate } from '@/lib/format'
import { todayIst } from '../owner/ist'
import { uploadMemberPhoto, useFingerprintIds, usePhotoUrl, useSetMemberDetails } from './members-api'
import { actionError } from './staff-api'

type Details = { fullName: string | null; phone: string | null; dob: string | null; avatarPath: string | null }

/** A round photo from the private member-photos bucket, or a person icon. */
export function MemberPhoto({ path, size = 'size-20' }: { path: string | null | undefined; size?: string }) {
  const url = usePhotoUrl(path)
  return (
    <span className={`grid ${size} shrink-0 place-items-center overflow-hidden rounded-full border bg-secondary`}>
      {url.data ? <img src={url.data} alt="" className="size-full object-cover" /> : <User size={32} className="text-muted-foreground" aria-hidden="true" />}
    </span>
  )
}

/** Name, phone, date of birth and photo of one member. Owner and front desk can edit. */
export function MemberDetailsPanel({ memberId, details }: { memberId: string; details: Details }) {
  const save = useSetMemberDetails()
  const ids = useFingerprintIds().data?.get(memberId)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [dob, setDob] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const start = () => {
    setName(details.fullName ?? '')
    setPhone(details.phone?.replace(/^\+91/, '') ?? '')
    setDob(details.dob ?? '')
    setFile(null)
    setError(null)
    setEditing(true)
  }

  const submit = async () => {
    const normal = normalizeIndianPhone(phone)
    if (name.trim().length < 2) return setError('Enter the full name')
    if (!normal) return setError('Enter a 10-digit mobile number')
    if (file && file.size > 2 * 1024 * 1024) return setError('Photo must be under 2 MB')
    setError(null)
    setBusy(true)
    try {
      const avatarPath = file ? await uploadMemberPhoto(memberId, file) : details.avatarPath
      await save.mutateAsync({ id: memberId, fullName: name.trim(), dob: dob || null, avatarPath, phone: normal })
      setEditing(false)
    } catch (e) {
      setError(actionError(e, "Couldn't save. Try again."))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Member details" className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <div className="flex flex-wrap items-center gap-4">
        <MemberPhoto path={details.avatarPath} />
        <dl className="grid min-w-0 flex-1 basis-44 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm [&_dd]:[overflow-wrap:anywhere]">
          <dt className="text-muted-foreground">Phone</dt>
          <dd className="font-semibold">{details.phone ?? '–'}</dd>
          <dt className="text-muted-foreground">Birthday</dt>
          <dd className="font-semibold">{details.dob ? formatDate(`${details.dob}T00:00:00+05:30`) : '–'}</dd>
          <dt className="text-muted-foreground">Fingerprint ID</dt>
          <dd className="font-semibold tabular-nums">{ids?.length ? ids.join(', ') : 'Not linked'}</dd>
        </dl>
      </div>
      {!editing ? (
        <button type="button" onClick={start} className="mt-4 h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">Edit details</button>
      ) : (
        <OpensHere><form className="mt-4 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit() }} noValidate>
          <Field label="Full name" name="m-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          <Field label="Mobile number (10 digits)" name="m-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Field label="Date of birth (optional)" name="m-dob" type="date" max={todayIst()} value={dob} onChange={(e) => setDob(e.target.value)} />
          <label className="inline-flex h-12 w-fit cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold hover:bg-foreground/10">
            <Camera size={18} aria-hidden="true" />
            {file ? file.name : details.avatarPath ? 'Change photo' : 'Add photo'}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className={primaryBtn}>{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" onClick={() => setEditing(false)} className="h-12 rounded-full border px-6 text-base font-medium">Cancel</button>
          </div>
        </form></OpensHere>
      )}
    </section>
  )
}
