import { Camera, CaretDown, PencilSimple, User } from '@phosphor-icons/react'
import { IMAGE_ACCEPT, imageErrorMessage, prepareImageFile } from '@/lib/image'
import { deleteImage } from '@/lib/media'
import { useState, type ReactNode } from 'react'
import { Field, primaryBtn, buttonRow } from '@/components/shared/Field'
import { OpensHere } from '@/components/shared/OpensHere'
import { Sheet } from '@/components/shared/Sheet'
import { FactRow } from '@/components/shared/ProfileHero'
import { daysBetween, todayIST } from '../member/dates'
import { normalizeIndianPhone } from '@/lib/contact'
import { formatDate, formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { todayIst } from '../owner/ist'
import { uploadMemberPhoto, useFingerprintIds, useGenderAddress, usePhotoUrl, useSetGenderAddress, useSetMemberDetails, type DirectoryRow } from './members-api'
import { TILE_LABEL, TONE } from '@/components/shared/StatTile'
import { GENDER_LABEL, GenderAddressFields } from './GenderAddressFields'
import { ContactButtons } from './comms/ContactButtons'
import { WelcomeCardButton } from './WelcomeCard'
import { actionError, useMemberPayments } from './staff-api'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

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
  const [photoError, setPhotoError] = useState<string | null>(null)
  const pickPhoto = async (f: File) => {
    setPhotoError(null)
    try {
      setFile(await prepareImageFile(f, { maxSide: 800 }))
    } catch (e) {
      setFile(null)
      setPhotoError(imageErrorMessage(e))
    }
  }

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
        <input type="file" accept={IMAGE_ACCEPT} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void pickPhoto(f) }} />
      </label>
      {photoError && <p role="alert" className="text-sm text-[var(--danger)]">{photoError}</p>}
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
      <div className={buttonRow}>
        <button type="submit" disabled={busy} className={primaryBtn}>{busy ? <><Spinner />Saving…</> : 'Save'}</button>
        <button type="button" onClick={onDone} className={btn('secondary', 'lg')}>Cancel</button>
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
    <section aria-label="Member details" className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4">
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
          <button type="button" onClick={() => setEditing(true)} className={btn('secondary', 'lg')}>Edit details</button>
          <WelcomeCardButton memberId={memberId} />
        </div>
      ) : (
        <DetailsForm memberId={memberId} details={details} onDone={() => setEditing(false)} />
      )}
    </section>
  )
}

/** The top of a member's page: the hero tile (photo, name, status, plan, days left, Edit), then quiet groups for contact and for
 *  plan and payments. `menu` is the owner's actions menu, in the hero's corner. */
export function MemberHeader({ member, menu }: { member: DirectoryRow; menu?: ReactNode }) {
  const ids = useFingerprintIds().data?.get(member.user_id)
  const [editing, setEditing] = useState(false)
  const d = detailsOf(member)
  const card = useGenderAddress(member.user_id).data
  const last = useMemberPayments(member.user_id).data?.find((p) => p.status === 'SUCCESS')
  const running = member.member_class === 'ACTIVE' && member.sub_status === 'ACTIVE' && member.sub_end
  const days = running ? daysBetween(todayIST(), member.sub_end) + 1 : null
  return (
    <header className="mb-6">
      {/* Phones: who (photo, name, contact), the two figure tiles, then the actions. PC: who and actions on the left, tiles on the right. */}
      <section aria-label="Member" className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="min-w-0 lg:col-start-1">
          <div className="flex items-center gap-4">
            <span className="shrink-0 rounded-full border-[3px] border-accent p-1"><MemberPhoto path={member.avatar_path} size="size-20" /></span>
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-2xl font-black leading-8">{member.full_name ?? member.email ?? 'Member'}</h1>
              <p className="break-all text-base leading-6 text-muted-foreground">{member.phone ?? 'No phone'}</p>
              {member.email && <p className="break-all text-base leading-6 text-muted-foreground">{member.email}</p>}
            </div>
            {menu && <div className="-mr-2 self-start">{menu}</div>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className={`flex h-32 min-w-0 flex-col rounded-[var(--radius-lg)] p-4 lg:h-40 ${TONE.coral}`}>
            <p className={TILE_LABEL}><span className="min-w-0 truncate">{days === 1 ? 'Day left' : 'Days left'}</span></p>
            <p className="dot-num whitespace-nowrap text-[3.5rem]" style={{ marginTop: 'auto' }}>{days != null && days > 0 ? String(days) : '–'}</p>
          </div>
          <div className={`flex h-32 min-w-0 flex-col rounded-[var(--radius-lg)] p-4 lg:h-40 ${TONE.refBlue}`}>
            <p className={TILE_LABEL}><span className="min-w-0 truncate">Plan</span></p>
            <div className="mt-auto min-w-0">
              <p className="line-clamp-2 break-words text-lg font-extrabold leading-6">{member.sub_plan ? member.sub_plan : 'None'}</p>
              {member.sub_end && <p className="truncate text-base leading-6">Ends {formatDate(`${member.sub_end}T00:00:00+05:30`)}</p>}
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-2 lg:col-start-1">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setEditing(true)} aria-haspopup="dialog" className={btn('primary', 'lg', 'flex-1')}>
              <PencilSimple size={18} weight="bold" aria-hidden="true" />
              Edit details
            </button>
            {member.phone && <ContactButtons phone={member.phone} />}
            <WelcomeCardButton memberId={member.user_id} />
          </div>
          <details className="group rounded-[var(--radius-lg)] border bg-card">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 font-semibold [&::-webkit-details-marker]:hidden">
              More details
              <CaretDown size={18} className="text-muted-foreground transition-transform duration-[var(--dur-fast)] group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
            </summary>
            <div className="flex flex-col gap-2 px-4 pb-4">
              <FactRow label="Birthday">{member.date_of_birth ? formatDate(`${member.date_of_birth}T00:00:00+05:30`) : 'Not saved'}</FactRow>
              <FactRow label="Gender">{card?.gender ? GENDER_LABEL[card.gender] : 'Not saved'}</FactRow>
              <FactRow label="Address">{card?.address ?? 'Not saved'}</FactRow>
              <FactRow label="Last payment">{last ? `${formatINR(Number(last.amount))} on ${shortDate(last.paid_at ?? last.created_at)}` : 'None yet'}</FactRow>
              {ids?.length ? <FactRow label="Fingerprint ID">{ids.join(', ')}</FactRow> : null}
            </div>
          </details>
        </div>
      </section>

      {/* Editing opens over the page in a sheet (bottom on phones, centred on PC), so the page does not jump. */}
      <Sheet open={editing} onClose={() => setEditing(false)} title="Edit details">
        <DetailsForm memberId={member.user_id} details={d} onDone={() => setEditing(false)} inSheet />
      </Sheet>
    </header>
  )
}
