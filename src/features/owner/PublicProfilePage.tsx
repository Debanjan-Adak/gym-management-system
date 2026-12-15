import { zodResolver } from '@hookform/resolvers/zod'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Field, primaryBtn, TextAreaField } from '@/components/shared/Field'
import { TILE_LABEL } from '@/components/shared/StatTile'
import { gymLogoUrl, useGymProfile } from '@/features/public/api'
import { usePublicProfileEdit, useSavePublicProfile } from './api'
import { useRemoveGymLogo, useUploadGymLogo } from './media-api'
import { Spinner } from '@/components/ui/spinner'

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
const box = 'flex flex-col gap-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5'

function ProfileForm({ initial }: { initial: Values }) {
  const save = useSavePublicProfile()
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial })
  const e = formState.errors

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

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-[var(--tile-gap)] lg:grid-cols-2 lg:items-start [&>*]:min-w-0" noValidate>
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
      <div className="flex flex-col gap-3 lg:col-span-2">
      {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save. Try again.</p>}
      {save.isSuccess && <p role="status" className="text-sm font-semibold text-[var(--success)]">Saved</p>}
      <button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? <><Spinner />Saving…</> : 'Save changes'}</button>
      </div>
    </form>
  )
}

/** The gym logo shown in the side menu. Picked from the phone or computer, shrunk before upload. */
function LogoSection() {
  const { data: gym } = useGymProfile()
  const upload = useUploadGymLogo()
  const remove = useRemoveGymLogo()
  const url = gymLogoUrl(gym)
  const busy = upload.isPending || remove.isPending

  return (
    <section className="mb-[var(--tile-gap)] flex flex-col items-center text-center">
      <span className="rounded-full p-1 ring-2 ring-[var(--success)]">
        <span className="grid size-24 place-items-center overflow-hidden rounded-full bg-black text-white lg:size-28">
          {url ? <img src={url} alt="Gym logo" className="size-full object-cover" /> : <span className="font-heading text-4xl font-black">{gym?.gym_name.charAt(0) ?? 'G'}</span>}
        </span>
      </span>
      <p className="mt-3 max-w-full break-words text-2xl font-black leading-tight lg:text-3xl">{gym?.gym_name}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <label className={`inline-flex h-12 cursor-pointer items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-black hover:bg-[var(--success)] ${busy ? 'pointer-events-none opacity-60' : ''}`}>
          {upload.isPending ? <><Spinner />Uploading…</> : url ? 'Change logo' : 'Add logo'}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) upload.mutate(f)
            }}
          />
        </label>
        {url && (
          <button type="button" disabled={busy} onClick={() => remove.mutate()} className="h-12 rounded-full px-5 text-sm font-bold text-[var(--danger)] hover:bg-[var(--danger)]/10">
            Remove
          </button>
        )}
      </div>
      {(upload.isError || remove.isError) && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn't save the logo. Try again.</p>}
    </section>
  )
}

export default function PublicProfilePage() {
  const profile = usePublicProfileEdit()

  if (profile.isPending) return <SkeletonCard className="h-40 rounded-[var(--radius-lg)]" />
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
      <div className="lg:max-w-5xl">
        <LogoSection />
        <ProfileForm initial={initial} />
      </div>
    </>
  )
}
