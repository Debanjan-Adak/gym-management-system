import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { z } from 'zod'
import { Field, primaryBtn, TextAreaField } from '@/components/shared/Field'
import { usePublicProfileEdit, useSavePublicProfile } from './api'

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
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <Field label="Gym name" error={e.gym_name?.message} {...register('gym_name')} />
      <TextAreaField label="About the gym (optional)" maxLength={1000} error={e.description?.message} {...register('description')} />
      <Field label="Address (optional)" error={e.address?.message} {...register('address')} />
      <Field label="City (optional)" error={e.city?.message} {...register('city')} />
      <Field label="State (optional)" error={e.state?.message} {...register('state')} />
      <Field label="Postal code (optional)" inputMode="numeric" error={e.postal_code?.message} {...register('postal_code')} />
      <Field label="Public phone (optional)" type="tel" inputMode="tel" error={e.public_phone?.message} {...register('public_phone')} />
      <Field label="Public email (optional)" type="email" inputMode="email" error={e.public_email?.message} {...register('public_email')} />
      <Field label="Website (optional)" type="url" inputMode="url" error={e.website_url?.message} {...register('website_url')} />
      {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save. Please try again.</p>}
      {save.isSuccess && <p role="status" className="text-sm text-[var(--success)]">Saved. The public pages now show this.</p>}
      <button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? 'Saving…' : 'Save'}</button>
    </form>
  )
}

export default function PublicProfilePage() {
  const profile = usePublicProfileEdit()
  const back = <Link to="/owner/more" className="inline-flex min-h-12 min-w-12 items-center text-sm underline">Back</Link>

  if (profile.isPending) return <>{back}<div className="h-40 animate-pulse rounded-[var(--radius-lg)] bg-card" aria-busy="true" /></>
  if (profile.isError || !profile.data) return <>{back}<p role="alert">Couldn't load the public profile.</p></>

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
      {back}
      <h1 className="mb-1 text-4xl font-black">Public profile</h1>
      <p className="mb-4 text-sm text-muted-foreground">This is what visitors see on the home page. It is public.</p>
      <ProfileForm initial={initial} />
    </>
  )
}
