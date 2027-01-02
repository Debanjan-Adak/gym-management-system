import { ContactIcons } from '@/components/shared/ContactIcons'
import { registrationText } from '@/features/staff/comms/wa-text'
import { useGymProfile } from '@/features/public/api'
import { NoValue } from '@/components/shared/NoValue'
import { Camera } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { useCloseToList, useUnsaved, Window } from '@/components/shared/Window'
import { RowTag } from '@/components/shared/ListCard'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { useAuth } from '@/features/auth/AuthProvider'
import { formatDate } from '@/lib/format'
import { useRealtimeInvalidate } from '@/lib/supabase/realtime'
import { GENDER_LABEL } from '@/features/staff/GenderAddressFields'
import { WelcomeCard } from '@/features/staff/WelcomeCard'
import { keptUpload } from '@/features/reception/photo-queue'
import { usePhotoInput } from '@/features/reception/usePhotoInput'
import { imageErrorMessage, prepareImageFile } from '@/lib/image'
import { deleteImage, uploadImage } from '@/lib/media'
import { useWide } from '@/lib/useWide'
import { Unavailable } from '@/components/shared/Unavailable'
import { useAllPlans, useCreateAccount, useDecideRegistration, useLinkFingerprintNow, useRegistration } from './api'
import { ACCOUNT, ApproveMember, FINGER, KIND, REVIEW, useFingers } from './registration-parts'
import { buttonRow, Field } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'
import { btn, btn as btnCls } from '@/components/shared/styles'
import { localPhone } from '@/lib/contact'

const box = 'kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4'
/** A step's name, with how far along it is at the other end. */
function StepTitle({ children, at, of }: { children: string; at: number; of: number }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="min-w-0 text-lg font-extrabold">{children}</h2>
      <span className="shrink-0 text-base text-muted-foreground">Step {at} of {of}</span>
    </div>
  )
}

/** One new registration on one screen, top to bottom: their details, approve with plan and payment, fingerprint,
 *  account, then the welcome card to send. Owner and front desk (the server lets only the owner decide trainers). */
export default function RegistrationDetailPage() {
  const { id } = useParams()
  return <Window open onClose={useCloseToList()} title={useRegistration(id).data?.full_name ?? 'Registration'} size="xl"><Registration id={id} /></Window>
}

function Registration({ id }: { id: string | undefined }) {
  const q = useRegistration(id)
  const plans = useAllPlans()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const fingerFor = useFingers()
  const decide = useDecideRegistration()
  const createAccount = useCreateAccount()
  const link = useLinkFingerprintNow()
  const isOwner = useAuth().roles.includes('OWNER')
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const photo = useApprovalPhoto(id ?? '')
  // Closing asks first only when a photo or a reason would be lost.
  useUnsaved(q.data?.status === 'PENDING_REVIEW' && (!!photo.url || (rejecting && !!reason.trim())))
  // Live: the row changes when it is approved and when the account is made. The fingerprint state refreshes
  // every 10 seconds (its queue table sends no realtime events to the browser).
  useRealtimeInvalidate({ table: 'registration_requests', filter: id ? `id=eq.${id}` : undefined, queryKey: ['owner', 'registration', id], enabled: !!id })

  if (q.isPending) return <ListSkeleton rows={4} />
  if (q.isLoadingError) return <Unavailable error={q.error} onRetry={() => void q.refetch()} />
  const r = q.data
  if (!r) return <p className="text-base">This registration isn’t here any more.</p>

  const member = r.registration_type === 'MEMBER'
  const plan = plans.data?.find((p) => p.id === r.chosen_plan)
  const finger = fingerFor(r)
  const pending = r.status === 'PENDING_REVIEW'
  // Trainer applications are the owner's to decide (the server refuses anyone else).
  const canDecide = member || isOwner
  const approved = r.status === 'APPROVED'
  const done = approved && r.provisioning_status === 'COMPLETED' && !!r.auth_user_id
  const steps = member ? 4 : 2
  const facts = [
    { k: 'Mobile', v: r.phone ? localPhone(r.phone) : <NoValue /> },
    { k: 'Sent', v: formatDate(r.submitted_at) },
    { k: 'Email', v: r.email ?? <NoValue />, wide: true },
    ...(member ? [
      { k: 'Gender', v: r.gender ? (GENDER_LABEL[r.gender] ?? r.gender) : <NoValue /> },
      { k: 'Birthday', v: r.date_of_birth ? formatDate(`${r.date_of_birth}T00:00:00+05:30`) : <NoValue /> },
      { k: 'Plan they picked', v: plan ? `${plan.name} · ${KIND[plan.kind] ?? plan.kind}` : <NoValue /> },
    ] : []),
  ]
  return (
    <>
      <p className="mb-4 flex flex-wrap items-center gap-2 text-base text-muted-foreground">
        <RowTag tone={pending ? 'warn' : approved ? 'good' : 'neutral'}>{REVIEW[r.status] ?? r.status}</RowTag>
        {member ? 'New member' : 'Trainer application'}
        <span className="ml-auto"><ContactIcons phone={r.phone} name={r.full_name} text={registrationText(r.status, r.full_name, gym)} /></span>
      </p>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start [&>*]:min-w-0">
        <section aria-label="Their details" className={box}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-base">
            {facts.map((f) => (
              <div key={f.k} className={`min-w-0 ${'wide' in f ? 'col-span-2' : ''}`}>
                <dt className="text-muted-foreground">{f.k}</dt>
                <dd className="font-semibold [overflow-wrap:anywhere]">{f.v}</dd>
              </div>
            ))}
            {member && (
              <div className="col-span-2">
                <dt className="text-muted-foreground">Address</dt>
                <dd className="font-semibold [overflow-wrap:anywhere]">{r.address ?? <NoValue />}</dd>
              </div>
            )}
          </dl>
        </section>

        <div className="flex flex-col gap-4">
          {pending && !canDecide && (
            <section className={box}><p className="text-base">Waiting for the owner to approve this trainer.</p></section>
          )}

          {pending && canDecide && member && !rejecting && (
            <section aria-label="Photo" className={box}>
              <StepTitle at={1} of={steps}>Photo</StepTitle>
              <ApprovalPhoto photo={photo} />
            </section>
          )}

          {pending && canDecide && (
            <section aria-label="Approve" className={box}>
              <StepTitle at={member ? 2 : 1} of={steps}>Approve</StepTitle>
              {member && !rejecting && <ApproveMember r={r} hasPhoto={!!photo.url} photoKey={photo.key} />}
              {!member && !rejecting && (
                <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, decision: 'APPROVE' })} className={btnCls('primary', 'lg', 'w-full lg:w-fit')}>
                  {decide.isPending ? <><Spinner />Approving…</> : 'Approve'}
                </button>
              )}
              {!rejecting ? (
                <button type="button" onClick={() => setRejecting(true)} className={btnCls('secondary', 'lg', 'mt-2 w-full lg:w-fit')}>Reject</button>
              ) : (
                <div className="flex flex-col gap-2">
                  <Field label="Reason (the applicant is not told)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
                  <div className={buttonRow}>
                    <button type="button" disabled={decide.isPending || reason.trim().length < 3}
                      onClick={() => decide.mutate({ id: r.id, decision: 'REJECT', reason: reason.trim() }, { onSuccess: () => { photo.discard(); setRejecting(false) } })}
                      className={btnCls('dangerSolid', 'lg', 'lg:w-fit')}>Reject</button>
                    <button type="button" onClick={() => setRejecting(false)} className={btnCls('secondary', 'lg', 'lg:w-fit')}>Cancel</button>
                  </div>
                </div>
              )}
              {decide.isError && <p role="alert" className="mt-2 text-base text-[var(--danger)]">{decide.error.message}</p>}
            </section>
          )}

          {r.status === 'REJECTED' && (
            <section className={box}><p className="text-base">Rejected{r.rejection_reason ? `: ${r.rejection_reason}` : ''}</p></section>
          )}

          {approved && (
            <section aria-label="Fingerprint and account" className={box}>
              <StepTitle at={member ? 3 : 2} of={steps}>Fingerprint and account</StepTitle>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-base">
                <div>
                  <dt className="text-muted-foreground">Fingerprint</dt>
                  <dd className="font-semibold">{finger ? `${FINGER[finger.status] ?? finger.status}${finger.fingerprint_id != null ? ` · ID ${finger.fingerprint_id}` : ''}` : 'Waiting for the reader'}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Account</dt>
                  <dd className="font-semibold">{ACCOUNT[r.provisioning_status] ?? r.provisioning_status}</dd>
                </div>
              </dl>
              {r.provisioning_status === 'FAILED' && (
                <button type="button" disabled={createAccount.isPending} onClick={() => createAccount.mutate(r.id)} className={btnCls('primary', 'lg', 'mt-3 w-full lg:w-fit')}>
                  {createAccount.isPending ? <><Spinner />Creating…</> : 'Retry account'}
                </button>
              )}
              {r.provisioning_status === 'COMPLETED' && finger?.old && finger.status === 'ENROLLED' && (
                <button type="button" disabled={link.isPending} onClick={() => link.mutate(r.invitation_id)} className={btnCls('secondary', 'lg', 'mt-3 w-full lg:w-fit')}>
                  {link.isPending ? <><Spinner />Linking…</> : 'Link fingerprint now'}
                </button>
              )}
              {(createAccount.isError || link.isError) && <p role="alert" className="mt-2 text-base text-[var(--danger)]">That didn't work. Try again.</p>}
            </section>
          )}

          {done && member && (
            <section aria-label="Welcome card" className={box}>
              <StepTitle at={4} of={steps}>Welcome card</StepTitle>
              <WelcomeCard memberId={r.auth_user_id!} />
            </section>
          )}
        </div>
      </div>
    </>
  )
}

/** The photo taken for this application: held until Approve, so a failed try keeps it. */
function useApprovalPhoto(requestId: string) {
  const [blob, setBlob] = useState<Blob | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [kept] = useState(() => keptUpload((b) => uploadImage('member', b, requestId), deleteImage))
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  return {
    url, error, key: kept.key,
    async take(file: File) {
      setError(null)
      try {
        const next = await prepareImageFile(file, { maxSide: 800 })
        kept.set(next)
        setBlob(next)
      } catch (e) {
        setError(imageErrorMessage(e))
      }
    },
    /** Rejected: an upload already made is not needed. */
    discard() {
      kept.set(null)
      setBlob(null)
    },
  }
}

function ApprovalPhoto({ photo }: { photo: ReturnType<typeof useApprovalPhoto> }) {
  const wide = useWide()
  const input = usePhotoInput((f) => void photo.take(f))
  const take = wide ? input.gallery : input.camera
  return (
    <div className="flex flex-col gap-2">
      {input.inputs}
      {photo.url && <img src={photo.url} alt="The photo just taken" className="max-h-64 w-full rounded-[var(--radius-md)] object-contain" />}
      {photo.error && <p role="alert" className="text-base text-[var(--danger)]">{photo.error}</p>}
      <button type="button" onClick={take} className={btn(photo.url ? 'secondary' : 'primary', 'lg', 'w-full lg:w-fit')}>
        <Camera weight="fill" aria-hidden="true" />{photo.url ? 'Retake' : wide ? 'Choose photo' : 'Take photo'}
      </button>
      {!wide && !photo.url && <button type="button" onClick={input.gallery} className={btn('quiet', 'lg', 'w-full')}>Choose from phone</button>}
    </div>
  )
}
