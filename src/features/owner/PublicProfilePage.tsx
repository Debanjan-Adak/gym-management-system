import { Photo } from '@/components/shared/Photo'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { FormSkeleton } from '@/components/shared/Skeleton'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Field, primaryBtn, TextAreaField } from '@/components/shared/Field'
import { TILE_LABEL } from '@/components/shared/StatTile'
import { PreviewCard, PreviewLayout } from '@/components/shared/PreviewLayout'
import { IMAGE_ACCEPT, imageErrorMessage, prepareImageFile } from '@/lib/image'
import { gymLogoUrl, useGymProfile } from '@/features/public/api'
import { usePublicProfileEdit, useSavePublicProfile } from './api'
import { useRemoveGymLogo, useUploadGymLogo } from './media-api'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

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
const box = 'flex flex-col gap-4 rounded-[var(--radius-lg)] border bg-card p-4'

function ProfileForm({ initial }: { initial: Values }) {
  const save = useSavePublicProfile()
  const { register, handleSubmit, formState, control } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial })
  const e = formState.errors
  const live = useWatch({ control })
  const { data: gym } = useGymProfile()
  const logo = gymLogoUrl(gym)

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
    })

  const place = [live.address, live.city, live.state, live.postal_code].map((x) => x?.trim()).filter(Boolean).join(', ')
  const preview = (
    <PreviewCard>
      <div className="flex items-center gap-4 border-b p-4">
        <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-black text-white ring-2 ring-[var(--success)]">
          {logo ? <Photo src={logo} alt="" width={64} height={64} className="size-full object-cover" /> : <span className="font-heading text-2xl font-black">{[...(live.gym_name || 'G')][0]}</span>}
        </span>
        <p className="min-w-0 break-words text-2xl font-black leading-tight">{live.gym_name?.trim() || 'Your gym'}</p>
      </div>
      <div className="flex flex-col gap-4 p-4 text-sm">
        <p className={live.description?.trim() ? 'whitespace-pre-line' : 'text-muted-foreground'}>{live.description?.trim() || 'What you write about the gym shows here.'}</p>
        <dl className="grid gap-3">
          {place && <div><dt className="text-muted-foreground">Address</dt><dd className="font-semibold">{place}</dd></div>}
          {live.public_phone?.trim() && <div><dt className="text-muted-foreground">Phone</dt><dd className="font-semibold tabular-nums">{live.public_phone}</dd></div>}
          {live.public_email?.trim() && <div><dt className="text-muted-foreground">Email</dt><dd className="break-all font-semibold">{live.public_email}</dd></div>}
          {live.website_url?.trim() && <div><dt className="text-muted-foreground">Website</dt><dd className="break-all font-semibold">{live.website_url}</dd></div>}
        </dl>
      </div>
    </PreviewCard>
  )

  return (
    <PreviewLayout label="Preview of the public profile" preview={preview}>
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 lg:max-w-xl [&>*]:min-w-0" noValidate>
      <LogoSection />
      <section className={box}>
      <h2 className={TILE_LABEL}>The gym</h2>
      <Field label="Gym name" error={e.gym_name?.message} {...register('gym_name')} />
      <TextAreaField label="About the gym (optional)" maxLength={1000} error={e.description?.message} {...register('description')} />
      </section>
      <section className={box}>
      <h2 className={TILE_LABEL}>Address</h2>
      <Field label="Address (optional)" error={e.address?.message} {...register('address')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="City (optional)" error={e.city?.message} {...register('city')} />
        <Field label="State (optional)" error={e.state?.message} {...register('state')} />
      </div>
      <Field label="Postal code (optional)" inputMode="numeric" error={e.postal_code?.message} {...register('postal_code')} />
      </section>
      <section className={box}>
      <h2 className={TILE_LABEL}>Contact</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Public phone (optional)" type="tel" inputMode="tel" error={e.public_phone?.message} {...register('public_phone')} />
        <Field label="Public email (optional)" type="email" inputMode="email" error={e.public_email?.message} {...register('public_email')} />
      </div>
      <Field label="Website (optional)" type="url" inputMode="url" error={e.website_url?.message} {...register('website_url')} />
      </section>
      <div className="flex flex-col gap-3">
      {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save. Try again.</p>}
      {save.isSuccess && <p role="status" className="text-sm font-semibold text-[var(--success)]">Saved</p>}
      <button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? <><Spinner />Saving…</> : 'Save changes'}</button>
      </div>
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
    <section className={`${box} !flex-row flex-wrap items-center`}>
      <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-black text-white ring-2 ring-[var(--success)]">
        {url ? <Photo src={url} alt="Gym logo" width={64} height={64} className="size-full object-cover" /> : <span className="font-heading text-2xl font-black">{[...(gym?.gym_name ?? 'G')][0]}</span>}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className={TILE_LABEL}>Logo</h2>
        <p className="text-sm text-muted-foreground">Shown in the side menu and on the public page.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <label className={`inline-flex h-12 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold hover:bg-foreground/10 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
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
      {photoError && <p role="alert" className="basis-full text-sm text-[var(--danger)]">{photoError}</p>}
      {(upload.isError || remove.isError) && <p role="alert" className="basis-full text-sm text-[var(--danger)]">Couldn't save the logo. Try again.</p>}
    </section>
  )
}

export default function PublicProfilePage() {
  const profile = usePublicProfileEdit()

  if (profile.isPending) return <FormSkeleton fields={4} />
  if (profile.isError || !profile.data) return <p role="alert">Couldn't load the public profile</p>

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
      <h1 className="mb-4 text-4xl font-black">Public profile</h1>
      <ProfileForm initial={initial} />
    </>
  )
}
