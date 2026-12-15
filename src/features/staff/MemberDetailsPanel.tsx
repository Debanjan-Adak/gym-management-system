import { Camera, PencilSimple, User } from '@phosphor-icons/react'
import { deleteImage } from '@/lib/media'
import { useState, type ReactNode } from 'react'
import { RowTag } from '@/components/shared/ListCard'
import { Field, primaryBtn, buttonRow } from '@/components/shared/Field'
import { OpensHere } from '@/components/shared/OpensHere'
import { Sheet } from '@/components/shared/Sheet'
import { normalizeIndianPhone } from '@/lib/contact'
import { formatDate, formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { todayIst } from '../owner/ist'
import { classLabel, uploadMemberPhoto, useFingerprintIds, useGenderAddress, usePhotoUrl, useSetGenderAddress, useSetMemberDetails, type DirectoryRow } from './members-api'
import { GENDER_LABEL, GenderAddressFields } from './GenderAddressFields'
import { ContactButtons } from './comms/ContactButtons'
import { WelcomeCardButton } from './WelcomeCard'
import { actionError, useMemberPayments } from './staff-api'
import { Spinner } from '@/components/ui/spinner'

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

/** The edit form for name, phone, date of birth and photo. Owner and front desk. */
function DetailsForm({ memberId, details, onDone, inSheet = false }: { memberId: string; details: Details; onDone: () => void; inSheet?: boolean }) {
  const save = useSetMemberDetails()
  const saveCard = useSetGenderAddress()
  const card = useGenderAddress(memberId).data
  const [gender, setGender] = useState(card?.gender ?? '')
  const [address, setAddress] = useState(card?.address ?? '')
  const [name, setName] = useState(details.fullName ?? '')
  const [phone, setPhone] = useState(details.phone?.replace(/^\+91/, '') ?? '')
  const [dob, setDob] = useState(details.dob ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    const normal = normalizeIndianPhone(phone)
    if (name.trim().length < 2) return setError('Enter the full name')
    if (!normal) return setError('Enter a 10-digit mobile number')
    setError(null)
    setBusy(true)
    try {
      const avatarPath = file ? await uploadMemberPhoto(memberId, file) : details.avatarPath
      await save.mutateAsync({ id: memberId, fullName: name.trim(), dob: dob || null, avatarPath, phone: normal })
      if (gender !== (card?.gender ?? '') || address.trim() !== (card?.address ?? '')) await saveCard.mutateAsync({ id: memberId, gender, address })
      if (file) await deleteImage(details.avatarPath) // the replaced photo
      onDone()
    } catch (e) {
      setError(actionError(e, "Couldn't save. Try again."))
    } finally {
      setBusy(false)
    }
  }

  const form = (
    <form className={`flex flex-col gap-3 ${inSheet ? '' : 'mt-4 max-w-md'}`} onSubmit={(e) => { e.preventDefault(); void submit() }} noValidate>
      <Field label="Full name" name="m-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
      <Field label="Mobile number (10 digits)" name="m-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <Field label="Date of birth (optional)" name="m-dob" type="date" max={todayIst()} value={dob} onChange={(e) => setDob(e.target.value)} />
      <GenderAddressFields gender={gender} address={address} onGender={setGender} onAddress={setAddress} />
      <label className="inline-flex h-12 w-fit cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold hover:bg-foreground/10">
        <Camera size={18} aria-hidden="true" />
        {file ? file.name : details.avatarPath ? 'Change photo' : 'Add photo'}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
      <div className={buttonRow}>
        <button type="submit" disabled={busy} className={primaryBtn}>{busy ? <><Spinner />Saving…</> : 'Save'}</button>
        <button type="button" onClick={onDone} className="h-12 rounded-full border px-6 text-base font-medium">Cancel</button>
      </div>
    </form>
  )
  return inSheet ? form : <OpensHere>{form}</OpensHere>
}

const detailsOf = (m: DirectoryRow): Details => ({ fullName: m.full_name, phone: m.phone, dob: m.date_of_birth, avatarPath: m.avatar_path })

/** Name, phone, date of birth and photo of one member, as a card. Owner and front desk can edit. */
export function MemberDetailsPanel({ memberId, details }: { memberId: string; details: Details }) {
  const ids = useFingerprintIds().data?.get(memberId)
  const card = useGenderAddress(memberId).data
  const [editing, setEditing] = useState(false)
  return (
    <section aria-label="Member details" className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <div className="flex flex-wrap items-center gap-4">
        <MemberPhoto path={details.avatarPath} />
        <dl className="grid min-w-0 flex-1 basis-44 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm [&_dd]:[overflow-wrap:anywhere]">
          <dt className="text-muted-foreground">Phone</dt>
          <dd className="font-semibold">{details.phone ?? '–'}</dd>
          <dt className="text-muted-foreground">Birthday</dt>
          <dd className="font-semibold">{details.dob ? formatDate(`${details.dob}T00:00:00+05:30`) : '–'}</dd>
          <dt className="text-muted-foreground">Gender</dt>
          <dd className="font-semibold">{card?.gender ? GENDER_LABEL[card.gender] : '–'}</dd>
          <dt className="text-muted-foreground">Address</dt>
          <dd className="font-semibold">{card?.address ?? '–'}</dd>
          <dt className="text-muted-foreground">Fingerprint ID</dt>
          <dd className="font-semibold tabular-nums">{ids?.length ? ids.join(', ') : 'Not linked'}</dd>
        </dl>
      </div>
      {!editing ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => setEditing(true)} className="h-12 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">Edit details</button>
          <WelcomeCardButton memberId={memberId} />
        </div>
      ) : (
        <DetailsForm memberId={memberId} details={details} onDone={() => setEditing(false)} />
      )}
    </section>
  )
}

/** The top of a member's page: photo, name, status and the facts staff look for (phone, birthday, fingerprint ID),
 *  then call / WhatsApp / SMS and Edit. `menu` is the owner's actions menu, on the name line. */
export function MemberHeader({ member, menu }: { member: DirectoryRow; menu?: ReactNode }) {
  const ids = useFingerprintIds().data?.get(member.user_id)
  const [editing, setEditing] = useState(false)
  const d = detailsOf(member)
  const card = useGenderAddress(member.user_id).data
  const last = useMemberPayments(member.user_id).data?.find((p) => p.status === 'SUCCESS')
  const facts = [
    { k: 'Last payment', v: last ? `${formatINR(Number(last.amount))} · ${shortDate(last.paid_at ?? last.created_at)}` : 'None yet' },
    { k: 'Phone', v: member.phone ?? 'Not saved' },
    { k: 'Birthday', v: member.date_of_birth ? formatDate(`${member.date_of_birth}T00:00:00+05:30`) : 'Not saved' },
    { k: 'Fingerprint ID', v: ids?.length ? ids.join(', ') : 'Not linked' },
    { k: 'Gender', v: card?.gender ? GENDER_LABEL[card.gender] : 'Not saved' },
    { k: 'Address', v: card?.address ?? 'Not saved' },
  ]
  return (
    <header className="mb-6 flex flex-col items-center text-center">
      {/* The shape every profile shares: a ringed photo, the name, status chips, the facts in one card, then the actions. */}
      <div className="relative flex w-full flex-col items-center">
        {menu && <div className="absolute right-0 top-0 -mr-2">{menu}</div>}
        <span className="rounded-full p-1 ring-2 ring-[var(--success)]">
          <MemberPhoto path={member.avatar_path} size="size-24 lg:size-28" />
        </span>
        <h1 className="mt-3 max-w-full break-words px-10 text-2xl font-black leading-tight lg:text-4xl">{member.full_name ?? member.email ?? 'Member'}</h1>
        {member.full_name && member.email && <p className="mt-1 max-w-full text-sm text-muted-foreground [overflow-wrap:anywhere]">{member.email}</p>}
        <p className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <RowTag tone={member.sub_status === 'FROZEN' ? 'info' : member.member_class === 'ACTIVE' ? 'good' : member.member_class === 'EXPIRED' || member.member_class === 'BLOCKED' ? 'bad' : 'neutral'}>{classLabel(member)}</RowTag>
        </p>
      </div>
      <dl className="mt-5 grid w-full grid-cols-2 gap-x-4 gap-y-3 rounded-[var(--radius-lg)] border bg-card p-4 text-left text-sm sm:grid-cols-3 lg:grid-cols-6 lg:p-5">
        {facts.map((f) => (
          <div key={f.k} className="min-w-0">
            <dt className="text-muted-foreground">{f.k}</dt>
            <dd className="truncate font-semibold tabular-nums">{f.v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-center">
        {/* No number: the Phone fact above already says so, so no second notice here. */}
        {member.phone && <ContactButtons phone={member.phone} />}
        <button type="button" onClick={() => setEditing(true)} aria-haspopup="dialog" className="inline-flex h-12 items-center justify-center gap-2 rounded-full border px-4 text-sm font-semibold hover:bg-foreground/10">
          <PencilSimple size={18} weight="bold" aria-hidden="true" />
          Edit details
        </button>
        <WelcomeCardButton memberId={member.user_id} />
      </div>
      {/* Editing opens over the page in a sheet (bottom on phones, centred on PC), so the page does not jump. */}
      <Sheet open={editing} onClose={() => setEditing(false)} title="Edit details">
        <DetailsForm memberId={member.user_id} details={d} onDone={() => setEditing(false)} inSheet />
      </Sheet>
    </header>
  )
}
