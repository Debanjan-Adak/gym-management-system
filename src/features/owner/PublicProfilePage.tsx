import { Unavailable } from '@/components/shared/Unavailable'
import { Photo } from '@/components/shared/Photo'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { FormSkeleton } from '@/components/shared/Skeleton'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Field, TextAreaField } from '@/components/shared/Field'
import { PageHead } from '@/components/kit'
import { PreviewLayout } from '@/components/shared/PreviewLayout'
import { IMAGE_ACCEPT, imageErrorMessage, prepareImageFile } from '@/lib/image'
import { gymLogoUrl, useGymProfile } from '@/features/public/api'
import { usePublicProfileEdit, useSavePublicProfile } from './api'
import { useRemoveGymLogo, useUploadGymLogo } from './media-api'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'
import { ArrowSquareOut, WhatsappLogo } from '@phosphor-icons/react'
import { GymCard } from '@/features/public/GymCard'
import { appUrl } from '@/lib/app-url'
import { changed } from '@/lib/changed'
import { waShare } from '@/lib/contact'
import { toast } from '@/lib/toast'

const optionalEmail = z.string().trim().refine((v) => v === '' || z.email().safeParse(v).success, 'Enter a valid email')
const optionalUrl = z.string().trim().refine((v) => v === '' || /^https?:\/\/\S+\.\S+/.test(v), 'Start with http:// or https://')

const schema = z.object({
  gym_name: z.string().trim().min(2, 'Add the gym name').max(100, 'Keep it under 100 characters'),
  description: z.string().trim().max(1000, 'Keep it under 1000 characters'),
  address: z.string().trim().max(200),
  city: z.string().trim().max(80),
  state: z.string().trim().max(80),
  postal_code: z.string().trim().max(20),
  public_phone: z.string().trim().max(30),
  public_email: optionalEmail,
  website_url: optionalUrl,
})
type Values = z.infer<typeof schema>
const nz = (s: string) => (s ? s : null)
const head = 'text-lg font-extrabold'

const card = 'kit-tone-ink kit-card flex min-w-0 flex-col gap-4 rounded-[var(--radius-lg)] p-4'

/** What visitors see, live, with the page one tap away; under it (beside it on PC) the three things they look for: the gym, where it is, how to reach it. */
function ProfileForm({ initial }: { initial: Values }) {
  const save = useSavePublicProfile()
  // `values`: a form opened on cached data takes the fresh row when it arrives, but keeps what was typed. Without it the untouched form would count as edited.
  const { register, handleSubmit, formState, control, reset } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial, values: initial, resetOptions: { keepDirtyValues: true } })
  const e = formState.errors
  const live = useWatch({ control })
  const dirty = changed(initial, live)

  const onSubmit = (v: Values) =>
    save.mutate({
      gym_name: v.gym_name,
      description: nz(v.description),
      address: nz(v.address),
      city: nz(v.city),
      state: nz(v.state),
      postal_code: nz(v.postal_code),
      public_phone: nz(v.public_phone),
      public_email: nz(v.public_email),
      website_url: nz(v.website_url),
    }, { onSuccess: () => toast({ tone: 'done', title: 'Public profile saved' }) })

  const preview = (
    <div className="flex flex-col gap-2">
      <GymCard gym={live} heading="p" />
      <div className="grid grid-cols-2 gap-2">
        <a href="/?preview" target="_blank" rel="noreferrer" className={btn('secondary', 'lg')}><ArrowSquareOut weight="fill" aria-hidden="true" />See page</a>
        <a href={waShare(`${initial.gym_name}: ${appUrl}`)} target="_blank" rel="noreferrer" className={btn('secondary', 'lg')}><WhatsappLogo weight="fill" aria-hidden="true" />Send link</a>
      </div>
    </div>
  )

  return (
    <PreviewLayout label="What visitors see" preview={preview} previewFirst>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <section aria-label="Gym" className={card}>
          <h2 className={head}>Gym</h2>
          <LogoSection />
          <Field label="Gym name" error={e.gym_name?.message} {...register('gym_name')} />
          <TextAreaField label="About" rows={4} maxLength={1000} placeholder="What you offer and who it is for" error={e.description?.message} {...register('description')} />
        </section>
        <section aria-label="Where" className={card}>
          <h2 className={head}>Where</h2>
          <Field label="Street address" autoComplete="street-address" error={e.address?.message} {...register('address')} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="City" autoComplete="address-level2" error={e.city?.message} {...register('city')} />
            <Field label="State" autoComplete="address-level1" error={e.state?.message} {...register('state')} />
            <Field label="PIN code" inputMode="numeric" autoComplete="postal-code" error={e.postal_code?.message} {...register('postal_code')} />
          </div>
        </section>
        <section aria-label="Contact" className={card}>
          <h2 className={head}>Contact</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone" type="tel" inputMode="tel" autoComplete="tel" error={e.public_phone?.message} {...register('public_phone')} />
            <Field label="Email" type="email" inputMode="email" autoComplete="email" error={e.public_email?.message} {...register('public_email')} />
          </div>
          <Field label="Website or Instagram" type="url" inputMode="url" placeholder="https://" error={e.website_url?.message} {...register('website_url')} />
        </section>
        {/* Only there when there is something to save; it floats above the phone's tab bar. */}
        {dirty && (
          <div className="page-in sticky bottom-24 z-10 flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-background p-2 lg:bottom-4">
            {save.isError && <p role="alert" className="px-2 text-base text-[var(--danger)]">Couldn’t save. Try again.</p>}
            <div className="flex gap-2">
              <button type="button" disabled={save.isPending} onClick={() => reset(initial)} className={btn('secondary', 'cta')}>Undo</button>
              <button type="submit" disabled={save.isPending} className={btn('primary', 'cta', 'flex-1')}>{save.isPending ? <><Spinner />Saving…</> : 'Save changes'}</button>
            </div>
          </div>
        )}
      </form>
    </PreviewLayout>
  )
}

/** The gym logo shown in the side menu. Picked from the phone or computer, shrunk before upload. */
function LogoSection() {
  const { data: gym } = useGymProfile()
  const upload = useUploadGymLogo()
  const remove = useRemoveGymLogo()
  const url = gymLogoUrl(gym)
  const busy = upload.isPending || remove.isPending
  const [photoError, setPhotoError] = useState<string | null>(null)
  const pickLogo = async (f: File) => {
    setPhotoError(null)
    try {
      upload.mutate(await prepareImageFile(f, { maxSide: 512, quality: 0.9 }))
    } catch (e) {
      setPhotoError(imageErrorMessage(e))
    }
  }

  return (
    <section aria-label="Logo" className="flex flex-wrap items-center gap-4">
      <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-black text-white ">
        {url ? <Photo src={url} alt="Gym logo" width={64} height={64} className="size-full object-cover" /> : <span className="font-heading text-2xl font-black">{[...(gym?.gym_name ?? 'G')][0]}</span>}
      </span>
      <span className="min-w-0 flex-1 text-base font-bold">Logo</span>
      <div className="flex flex-wrap gap-2">
        <label className={`inline-flex h-12 cursor-pointer items-center gap-2 rounded-full border px-4 text-base font-semibold hover:bg-foreground/10 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
          {upload.isPending ? <><Spinner />Uploading…</> : url ? 'Change logo' : 'Add logo'}
          <input
            type="file"
            accept={IMAGE_ACCEPT}
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void pickLogo(f)
            }}
          />
        </label>
        {url && (
          <button type="button" disabled={busy} onClick={() => remove.mutate()} className={btn('danger', 'lg')}>
            Remove
          </button>
        )}
      </div>
      {photoError && <p role="alert" className="basis-full text-base text-[var(--danger)]">{photoError}</p>}
      {(upload.isError || remove.isError) && <p role="alert" className="basis-full text-base text-[var(--danger)]">Couldn’t save the logo. Try again.</p>}
    </section>
  )
}

export default function PublicProfilePage() {
  const profile = usePublicProfileEdit()

  if (profile.isPending) return <FormSkeleton fields={4} />
  if (profile.isLoadingError || !profile.data) return <Unavailable error={profile.error} onRetry={() => void profile.refetch()} />

  const d = profile.data
  const initial: Values = {
    gym_name: d.gym_name,
    description: d.description ?? '',
    address: d.address ?? '',
    city: d.city ?? '',
    state: d.state ?? '',
    postal_code: d.postal_code ?? '',
    public_phone: d.public_phone ?? '',
    public_email: d.public_email ?? '',
    website_url: d.website_url ?? '',
  }

  return (
    <>
      <PageHead title="Public profile" />
      <ProfileForm initial={initial} />
    </>
  )
}
