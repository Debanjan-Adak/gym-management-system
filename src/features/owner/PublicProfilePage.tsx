import { Unavailable } from '@/components/shared/Unavailable'
import { Photo } from '@/components/shared/Photo'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { FormSkeleton } from '@/components/shared/Skeleton'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Field, TextAreaField } from '@/components/shared/Field'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { formFoot } from '@/components/shared/FormParts'
import { useUnsaved, Window } from '@/components/shared/Window'
import { PreviewLayout } from '@/components/shared/PreviewLayout'
import { IMAGE_ACCEPT, imageErrorMessage, prepareImageFile } from '@/lib/image'
import { gymLogoUrl, useGymProfile } from '@/features/public/api'
import { usePublicProfileEdit, useSavePublicProfile } from './api'
import { useRemoveGymLogo, useUploadGymLogo } from './media-api'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'
import { ArrowSquareOut, Barbell, MapPin, Phone, WhatsappLogo } from '@phosphor-icons/react'
import { GymCard } from '@/features/public/GymCard'
import { appUrl } from '@/lib/app-url'
import { changed } from '@/lib/changed'
import { waShare } from '@/lib/contact'
import { toast } from '@/lib/toast'
import { toWebsite } from './website'

const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`)
const schemas = {
  gym: z.object({ gym_name: text(100).min(2, 'Add the gym name'), description: text(1000) }),
  address: z.object({ address: text(200), city: text(80), state: text(80), postal_code: text(20) }),
  contact: z.object({
    public_phone: text(30),
    public_email: z.string().trim().refine((v) => v === '' || z.email().safeParse(v).success, 'Enter a valid email'),
    website_url: z.string().refine((v) => toWebsite(v) !== null, 'Enter a web address or @name').transform((v) => toWebsite(v) ?? ''),
  }),
}
type Section = keyof typeof schemas
type Values = z.infer<typeof schemas.gym> & z.infer<typeof schemas.address> & z.infer<typeof schemas.contact>

const rows = [
  { id: 'gym', title: 'Gym', Icon: Barbell, shows: (v: Values) => [v.gym_name, v.description].filter(Boolean).join(' · ') },
  { id: 'address', title: 'Address', Icon: MapPin, shows: (v: Values) => [v.address, v.city, v.state, v.postal_code].filter(Boolean).join(', ') },
  { id: 'contact', title: 'Contact', Icon: Phone, shows: (v: Values) => [v.public_phone, v.public_email, v.website_url].filter(Boolean).join(' · ') },
] as const

/** One row's fields in its window. It saves only its own columns, so the other rows are never written over. */
function SectionForm({ section, initial, onDone }: { section: Section; initial: Values; onDone: () => void }) {
  const save = useSavePublicProfile()
  const mine = Object.fromEntries(Object.keys(schemas[section].shape).map((k) => [k, initial[k as keyof Values]])) as Partial<Values>
  // `values`: a fresh row that arrives while the window is open is taken, but what was typed stays.
  const { register, handleSubmit, formState, control } = useForm<Partial<Values>>({ resolver: zodResolver(schemas[section] as z.ZodType<Partial<Values>, Partial<Values>>), defaultValues: mine, values: mine, resetOptions: { keepDirtyValues: true } })
  const e = formState.errors
  const dirty = changed(mine, useWatch({ control }))
  useUnsaved(dirty)

  const onSubmit = (v: Partial<Values>) => {
    if (!dirty) return onDone()
    save.mutate(Object.fromEntries(Object.entries(v).map(([k, value]) => [k, value || null])), {
      onSuccess: () => {
        toast({ tone: 'done', title: 'Public profile saved' })
        onDone()
      },
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      {section === 'gym' && (
        <>
          <LogoSection />
          <Field label="Gym name" error={e.gym_name?.message} {...register('gym_name')} />
          <TextAreaField label="About" rows={4} maxLength={1000} placeholder="What you offer and who it is for" error={e.description?.message} {...register('description')} />
        </>
      )}
      {section === 'address' && (
        <>
          <Field label="Street address" autoComplete="street-address" error={e.address?.message} {...register('address')} />
          <Field label="City" autoComplete="address-level2" error={e.city?.message} {...register('city')} />
          <Field label="State" autoComplete="address-level1" error={e.state?.message} {...register('state')} />
          <Field label="PIN code" inputMode="numeric" autoComplete="postal-code" error={e.postal_code?.message} {...register('postal_code')} />
        </>
      )}
      {section === 'contact' && (
        <>
          <Field label="Phone" type="tel" inputMode="tel" autoComplete="tel" error={e.public_phone?.message} {...register('public_phone')} />
          <Field label="Email" type="email" inputMode="email" autoComplete="email" error={e.public_email?.message} {...register('public_email')} />
          <Field label="Website or Instagram" type="url" inputMode="url" autoCapitalize="none" placeholder="@yourgym" error={e.website_url?.message} {...register('website_url')} />
        </>
      )}
      <div className={formFoot}>
        {save.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save. Try again.</p>}
        <button type="submit" disabled={save.isPending} className={btn('primary', 'cta', 'w-full')}>{save.isPending ? <><Spinner />Saving…</> : 'Save changes'}</button>
      </div>
    </form>
  )
}

/** The page as visitors see it, and a row for each of the three things they look for. A row opens its fields in a window. */
function Profile({ saved }: { saved: Values }) {
  const [section, setSection] = useState<Section>('gym')
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  const preview = (
    <div className="flex flex-col gap-2">
      <GymCard gym={saved} heading="p" />
      <div className="grid grid-cols-2 gap-2">
        <a href="/?preview" target="_blank" rel="noreferrer" className={btn('secondary', 'lg')}><ArrowSquareOut weight="fill" aria-hidden="true" />See page</a>
        <a href={waShare(`${saved.gym_name}: ${appUrl}`)} target="_blank" rel="noreferrer" className={btn('secondary', 'lg')}><WhatsappLogo weight="fill" aria-hidden="true" />Send link</a>
      </div>
    </div>
  )

  return (
    <PreviewLayout label="What visitors see" preview={preview} previewFirst>
      <RowGroup title="Details" bare>
        {rows.map((r) => <Row key={r.id} title={r.title} icon={r.Icon} line={r.shows(saved) || 'Not added'} onClick={() => { setSection(r.id); setOpen(true) }} />)}
      </RowGroup>
      <Window open={open} onClose={close} title={rows.find((r) => r.id === section)!.title}>
        <SectionForm key={section} section={section} initial={saved} onDone={close} />
      </Window>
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
      <span className={`grid size-16 shrink-0 place-items-center overflow-hidden rounded-full ${url ? 'bg-black' : 'bg-foreground/10'}`}>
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
  const saved: Values = {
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
      <Profile saved={saved} />
    </>
  )
}
