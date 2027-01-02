import { useGymProfile } from '@/features/public/api'
import { hello, planText } from './comms/wa-text'
import { Cake, CalendarCheck, Camera, CaretDown, ChatText, Check, Copy, Envelope, Fingerprint, MapPin, PencilSimple, Phone, User, type Icon as IconType } from '@phosphor-icons/react'
import { Block } from '@/components/kit'
import { IMAGE_ACCEPT, imageErrorMessage, prepareImageFile } from '@/lib/image'
import { deleteImage } from '@/lib/media'
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { Field, primaryBtn, buttonRow } from '@/components/shared/Field'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { useAuth } from '@/features/auth/AuthProvider'
import { OpensHere } from '@/components/shared/OpensHere'
import { useUnsaved, Window } from '@/components/shared/Window'
import { normalizeIndianPhone, smsHref, localPhone } from '@/lib/contact'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { MemberStatusTag } from '@/components/shared/StatusTag'
import { toast } from '@/lib/toast'
import { formatDate } from '@/lib/format'
import { planDaysLeft, todayIst } from '../owner/ist'
import { classLabel, uploadMemberPhoto, useFingerprintIds, useGenderAddress, useJoinedOn, useOwnerSetGender, usePhotoUrl, useSetGenderAddress, useSetMemberDetails, type DirectoryRow } from './members-api'
import { memberSince, sinceText } from '@/features/member/card/member-since'
import { GENDER_LABEL, GenderAddressFields } from './GenderAddressFields'
import { YogaTile } from './YogaClasses'
import { WelcomeCardButton } from './WelcomeCard'
import { Photo } from '@/components/shared/Photo'
import { actionError, useMemberSubscriptions } from './staff-api'
import { btn } from '@/components/shared/styles'

type Details = { fullName: string | null; phone: string | null; dob: string | null; avatarPath: string | null }

/** A round photo from the private member-photos bucket, or a person icon. */
export function MemberPhoto({ path, size = 'size-20' }: { path: string | null | undefined; size?: string }) {
  const url = usePhotoUrl(path)
  return (
    <span className={`grid ${size} shrink-0 place-items-center overflow-hidden rounded-full border bg-secondary`}>
      {url.data ? <Photo zoom src={url.data} alt="" width={96} height={96} className="size-full object-cover" /> : path && !url.isError ? null : <User size={32} className="text-muted-foreground" aria-hidden="true" />}
    </span>
  )
}

/** The edit form for name, phone, date of birth and photo. Owner and front desk. */
function DetailsForm({ memberId, details, onDone, inSheet = false }: { memberId: string; details: Details; onDone: () => void; inSheet?: boolean }) {
  const save = useSetMemberDetails()
  const saveCard = useSetGenderAddress()
  const card = useGenderAddress(memberId).data
  // Null until touched: the saved values may arrive after the form opens.
  const [pickedGender, setGender] = useState<string | null>(null)
  const [typedAddress, setAddress] = useState<string | null>(null)
  const gender = pickedGender ?? card?.gender ?? ''
  const address = typedAddress ?? card?.address ?? ''
  const isOwner = useAuth().roles.includes('OWNER')
  const correct = useOwnerSetGender()
  // Changing a saved gender is the owner's correction, and is asked first.
  const [asking, setAsking] = useState(false)
  const [name, setName] = useState(details.fullName ?? '')
  const [phone, setPhone] = useState(details.phone?.replace(/^\+91/, '') ?? '')
  const [dob, setDob] = useState(details.dob ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [wrong, setWrong] = useState<{ name?: string; phone?: string }>({})
  useUnsaved(pickedGender !== null || typedAddress !== null || !!file || name !== (details.fullName ?? '') || phone !== (details.phone?.replace(/^\+91/, '') ?? '') || dob !== (details.dob ?? ''))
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

  const submit = async (confirmed = false) => {
    const normal = normalizeIndianPhone(phone)
    const bad = { name: name.trim().length < 2 ? 'Enter the full name' : undefined, phone: normal ? undefined : 'Enter a 10-digit mobile number' }
    setWrong(bad)
    if (bad.name || !normal) return
    setError(null)
    const corrected = isOwner && !!card?.gender && gender !== card.gender
    if (corrected && !confirmed) return setAsking(true)
    setBusy(true)
    try {
      const avatarPath = file ? await uploadMemberPhoto(memberId, file) : details.avatarPath
      await save.mutateAsync({ id: memberId, fullName: name.trim(), dob: dob || null, avatarPath, phone: normal })
      if (corrected) await correct.mutateAsync({ id: memberId, gender })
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
    <form className={`flex flex-col gap-4 ${inSheet ? '' : 'mt-4 max-w-md'}`} onSubmit={(e) => { e.preventDefault(); void submit() }} noValidate>
      <Field label="Full name" name="m-name" value={name} error={wrong.name} onChange={(e) => { setName(e.target.value); setWrong((w) => ({ ...w, name: undefined })) }} autoComplete="off" />
      <Field label="Mobile number (10 digits)" name="m-phone" type="tel" inputMode="tel" autoComplete="off" value={phone} error={wrong.phone} onChange={(e) => { setPhone(e.target.value); setWrong((w) => ({ ...w, phone: undefined })) }} />
      <Field label="Date of birth (optional)" name="m-dob" type="date" max={todayIst()} value={dob} onChange={(e) => setDob(e.target.value)} />
      <GenderAddressFields gender={gender} address={address} onGender={setGender} onAddress={setAddress} locked={!isOwner && !!card?.gender} />
      <ConfirmSheet open={asking} title={`Change gender to ${GENDER_LABEL[gender]}?`} confirmLabel="Change gender" onConfirm={() => { setAsking(false); void submit(true) }} onClose={() => setAsking(false)} />
      <label className={btn('secondary', 'lg', 'w-fit max-w-full cursor-pointer')}>
        <Camera size={20} weight="fill" aria-hidden="true" />
        <span className="min-w-0 truncate">{file ? file.name : details.avatarPath ? 'Change photo' : 'Add photo'}</span>
        <input type="file" accept={IMAGE_ACCEPT} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void pickPhoto(f) }} />
      </label>
      {photoError && <p role="alert" className="text-base text-[var(--danger)]">{photoError}</p>}
      {error && <p role="alert" className="text-base text-[var(--danger)]">{error}</p>}
      <div className={buttonRow}>
        <button aria-busy={busy} type="submit" disabled={busy || !card} className={primaryBtn}>{busy ? 'Saving…' : 'Save'}</button>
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

/** An email or name that only wraps after @ or before a dot, never inside a word unless a part is wider than the line. */
const breakable = (text: string) => (
  <span className="[overflow-wrap:anywhere]">
    {text.split(/(?<=@)|(?=\.)/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)}
  </span>
)

/** Round contact buttons in the card's own tint, so the orange button is the only loud one. */
const quietContact = 'contents [&_a]:!bg-foreground/10 [&_a]:!text-foreground [&_a]:!shadow-none [&_a:hover]:!bg-foreground/20 [&_button]:!bg-foreground/10 [&_button]:!text-foreground [&_button]:!shadow-none'

/** The header's own boxes, empty, so the tabs under it stay where they are. */
export function MemberHeaderSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading member" className="kit-tone-ink kit-card flex flex-col gap-4 rounded-[var(--radius-lg)] p-4 @2xl:flex-row @2xl:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <span className="skeleton size-[4.875rem] shrink-0 rounded-full" />
        <div className="flex min-w-0 flex-col items-start gap-2">
          <span className="skeleton h-8 w-40 rounded-full" />
          <span className="skeleton h-8 w-16 rounded-full" />
        </div>
      </div>
      <span className="skeleton h-12 w-60 max-w-full shrink-0 rounded-full" />
    </div>
  )
}

/** Who the member is, first on their page: photo, name, status, and the contact buttons, Edit and `menu` (the "..." button). */
export function MemberHeader({ member, menu }: { member: DirectoryRow; menu?: ReactNode }) {
  const [editing, setEditing] = useState(false)
  const days = daysLeftOf(member)
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const text = days != null && days <= 7 ? planText(member.full_name, member.sub_plan, days, gym) : hello(member.full_name, gym)
  return (
    <section aria-label="Member" className="kit-tone-ink kit-card flex flex-col gap-4 rounded-[var(--radius-lg)] p-4 @2xl:flex-row @2xl:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <span className="vt-face shrink-0 rounded-full border-[3px] border-accent p-1"><MemberPhoto path={member.avatar_path} size="size-16" /></span>
        <div className="flex min-w-0 flex-col items-start gap-2">
          <h1 className="vt-name max-w-full text-2xl font-black leading-8">{breakable(member.full_name ?? member.email ?? 'Member')}</h1>
          <MemberStatusTag label={classLabel(member)} left={null} />
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className={quietContact}>
          <ContactIcons phone={member.phone} name={member.full_name} text={text} />
          <SmsIcon phone={member.phone} />
          <button type="button" onClick={() => setEditing(true)} aria-haspopup="dialog" aria-label="Edit details" className="kit-press grid size-11 shrink-0 place-items-center rounded-full hover:!bg-foreground/20 lg:size-12">
            <PencilSimple size={24} weight="fill" aria-hidden="true" />
          </button>
        </span>
        {menu && <div className="[&>button]:size-11 [&>button]:bg-foreground/10 [&>button]:!text-foreground [&>button:hover]:bg-foreground/20 lg:[&>button]:size-12">{menu}</div>}
      </div>

      {/* Editing opens over the page in a sheet (bottom on phones, centred on PC), so the page does not jump. */}
      <Window open={editing} onClose={() => setEditing(false)} title="Edit details">
        <DetailsForm memberId={member.user_id} details={detailsOf(member)} onDone={() => setEditing(false)} inSheet />
      </Window>
    </section>
  )
}

function SmsIcon({ phone }: { phone: string | null | undefined }) {
  const href = smsHref([phone])
  const cls = 'grid size-11 shrink-0 place-items-center rounded-full bg-white text-black max-[359px]:size-10 lg:size-12'
  return href
    ? <a href={href} aria-label="SMS" className={cls}><ChatText size={24} weight="fill" aria-hidden="true" /></a>
    : <button type="button" aria-label="SMS: no number saved" onClick={() => toast({ tone: 'info', title: 'No phone number saved', body: "Add a number to their details first." })} className={cls}><ChatText size={24} weight="fill" aria-hidden="true" /></button>
}

/** Days left on a running plan (0 = ends today); null without one. */
const daysLeftOf = (m: DirectoryRow) => (m.member_class === 'ACTIVE' && m.sub_status === 'ACTIVE' && m.sub_end ? planDaysLeft(m.sub_end) : null)

/** Visits, and yoga classes left on a gym plan: two tiles of one size, or visits across the row. */
export function MemberFigures({ member, visits90, onVisits }: {
  member: DirectoryRow
  /** Visits in the last 90 days; null while unknown. */
  visits90: number | null
  onVisits: () => void
}) {
  const sub = useMemberSubscriptions(member.user_id).data?.find((s) => s.status === 'ACTIVE')
  const yoga = sub?.plan_kind === 'GYM'
  return (
    <div className={`grid gap-2 ${yoga ? 'grid-cols-2' : ''}`}>
      <Block tone="lilac" icon={CalendarCheck} label="Visits, 90 days" figure={visits90 == null ? '–' : String(visits90)} fit="000" onOpen={onVisits} />
      {yoga && <YogaTile memberId={member.user_id} left={sub.yoga_classes_left ?? 0} fit="000" />}
    </div>
  )
}

/** Copies a phone number or email; the icon turns into a tick for a moment. */
function CopyButton({ text, what }: { text: string; what: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(id)
  }, [copied])
  const Icon = copied ? Check : Copy
  return (
    <button
      type="button" aria-label={copied ? `${what} copied` : `Copy ${what}`}
      onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true), () => toast({ tone: 'bad', title: 'Couldn’t copy' }))}
      className={`kit-press grid size-11 shrink-0 place-items-center rounded-full hover:bg-foreground/10 ${copied ? 'text-[var(--success)]' : 'text-muted-foreground'}`}
    >
      <Icon key={String(copied)} size={20} weight={copied ? 'bold' : 'fill'} aria-hidden="true" className="kit-swap" />
    </button>
  )
}

/** What is saved about a member, and only that: a "More details" fold on phones, an open card in the side column when wide. */
export function MemberFacts({ member }: { member: DirectoryRow }) {
  const ids = useFingerprintIds().data?.get(member.user_id)
  const card = useGenderAddress(member.user_id).data
  const since = memberSince(useMemberSubscriptions(member.user_id).data, useJoinedOn(member.user_id).data)
  const facts: { label: string; Icon: IconType; value: ReactNode; copy?: string }[] = [
    ...(member.phone ? [{ label: 'Phone', Icon: Phone, value: localPhone(member.phone), copy: member.phone }] : []),
    ...(member.email ? [{ label: 'Email', Icon: Envelope, value: breakable(member.email), copy: member.email }] : []),
    ...(member.date_of_birth ? [{ label: 'Birthday', Icon: Cake, value: formatDate(`${member.date_of_birth}T00:00:00+05:30`) }] : []),
    ...(card?.gender ? [{ label: 'Gender', Icon: User, value: GENDER_LABEL[card.gender] }] : []),
    ...(card?.address ? [{ label: 'Address', Icon: MapPin, value: card.address }] : []),
    ...(ids?.length ? [{ label: 'Fingerprint ID', Icon: Fingerprint, value: ids.join(', ') }] : []),
    ...(since ? [{ label: 'Member since', Icon: CalendarCheck, value: sinceText(since) }] : []),
  ]
  if (facts.length === 0) return null
  const rows = (
    <ul className="flex flex-col gap-3">
      {facts.map(({ label, Icon, value, copy }) => (
        <li key={label} className="flex items-center gap-2">
          <Icon size={24} weight="fill" className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-base leading-6 text-muted-foreground">{label}</span>
            <span className="block text-base font-bold leading-6 [overflow-wrap:anywhere]">{value}</span>
          </span>
          {copy && <CopyButton text={copy} what={label.toLowerCase()} />}
        </li>
      ))}
    </ul>
  )
  return (
    <>
      <details className="group kit-tone-ink kit-card rounded-[var(--radius-lg)] @3xl:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 font-bold [&::-webkit-details-marker]:hidden">
          More details
          <CaretDown size={20} className="text-muted-foreground transition-transform duration-[var(--dur-fast)] group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
        </summary>
        <div className="px-4 pb-4">{rows}</div>
      </details>
      <section aria-label="Details" className="kit-tone-ink kit-card hidden rounded-[var(--radius-lg)] p-4 @3xl:block">
        <h2 className="mb-3 text-lg font-extrabold">Details</h2>
        {rows}
      </section>
    </>
  )
}
