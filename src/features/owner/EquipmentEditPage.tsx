import { Photo } from '@/components/shared/Photo'
import { zodResolver } from '@hookform/resolvers/zod'
import { Camera, Sparkle } from '@phosphor-icons/react'
import { FormSkeleton } from '@/components/shared/Skeleton'
import { UnderConstruction } from '@/components/shared/UnderConstruction'
import { IMAGE_ACCEPT, imageErrorMessage, prepareImageFile } from '@/lib/image'
import { equipmentImageUrl } from '@/features/public/api'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { CheckField, Field, primaryBtn, SelectField, TextAreaField } from '@/components/shared/Field'
import { useEquipmentItem, useSaveEquipment } from './api'
import { uploadEquipmentImage } from './media-api'
import { Spinner } from '@/components/ui/spinner'
import { PreviewLayout } from '@/components/shared/PreviewLayout'
import { EquipmentPreview } from './EquipmentPreview'
import { EQUIPMENT_STATUS } from './equipment-status'
import { PageHead } from '@/components/kit'
import { btn } from '@/components/shared/styles'


const schema = z.object({
  name: z.string().trim().min(2, 'Add a name').max(100, 'Keep it under 100 characters'),
  category: z.string().trim().max(60, 'Keep it under 60 characters'),
  brand: z.string().trim().max(60, 'Keep it under 60 characters'),
  model: z.string().trim().max(60, 'Keep it under 60 characters'),
  public_description: z.string().trim().max(500, 'Keep it under 500 characters'),
  status: z.enum(['AVAILABLE', 'MAINTENANCE', 'RETIRED']),
  is_public: z.boolean(),
})
type Values = z.infer<typeof schema>
const nz = (s: string) => (s ? s : null)

/** Photo of the item: on a phone this opens the back camera, on a computer a file picker. Shown as a preview until saved. */
function PhotoPicker({ current, file, onPick, onClear }: { current: string | null; file: File | null; onPick: (f: File) => void; onClear: () => void }) {
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])
  const shown = preview ?? current
  const [error, setError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const pick = async (f: File) => {
    setError(null)
    setReading(true)
    try {
      onPick(await prepareImageFile(f, { maxSide: 1200 }))
    } catch (e) {
      setError(imageErrorMessage(e))
    } finally {
      setReading(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
    <div className="flex items-center gap-4">
      <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-[var(--radius-md)] border bg-secondary">
        {shown ? <Photo src={shown} alt="Equipment photo" width={96} height={96} className="size-full object-cover" /> : <Camera size={32} className="text-muted-foreground" aria-hidden="true" />}
      </div>
      <div className="flex flex-wrap gap-2">
        <label className="flex h-12 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">
          <Camera size={20} aria-hidden="true" />
          {reading ? <><Spinner />Reading photo…</> : shown ? 'Change photo' : 'Take photo'}
          <input
            type="file"
            accept={IMAGE_ACCEPT}
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void pick(f)
            }}
          />
        </label>
        {shown && (
          <button type="button" onClick={onClear} className={btn('quiet', 'lg')}>
            Remove
          </button>
        )}
      </div>
    </div>
    {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
    </div>
  )
}

export const NEW_EQUIPMENT: Values = { name: '', category: '', brand: '', model: '', public_description: '', status: 'AVAILABLE', is_public: true }

/** A titled group: the title sits outside, the related fields share one container. */
function Group({ title, flat, children }: { title: string; flat: boolean; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold">{title}</h2>
      <div className={`flex flex-col gap-4 ${flat ? '' : 'kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4'}`}>{children}</div>
    </section>
  )
}

/** The equipment form. On its own page it has the live preview beside it; in a sheet (`onDone`) it is the form alone. */
export function EquipmentForm({ id, initial, imagePath, onDone }: { id?: string; initial: Values; imagePath: string | null; onDone?: () => void }) {
  const navigate = useNavigate()
  const save = useSaveEquipment(id)
  const { register, handleSubmit, formState, control } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial })
  const live = useWatch({ control })
  const [file, setFile] = useState<File | null>(null)
  const [keepPath, setKeepPath] = useState(imagePath)
  const [uploading, setUploading] = useState(false)
  const [uploadFailed, setUploadFailed] = useState(false)

  const onSubmit = async (v: Values) => {
    let image_path = keepPath
    if (file) {
      setUploading(true)
      setUploadFailed(false)
      try {
        image_path = await uploadEquipmentImage(file)
      } catch {
        setUploadFailed(true)
        return
      } finally {
        setUploading(false)
      }
    }
    save.mutate(
      { name: v.name, category: nz(v.category), brand: nz(v.brand), model: nz(v.model), public_description: nz(v.public_description), status: v.status, is_public: v.is_public, image_path },
      { onSuccess: () => (onDone ? onDone() : navigate('/owner/equipment', { replace: true })) },
    )
  }
  const busy = uploading || save.isPending
  const picked = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => void (picked && URL.revokeObjectURL(picked)), [picked])

  const form = (
    <form onSubmit={handleSubmit(onSubmit)} className={`flex flex-col ${onDone ? 'gap-6' : 'gap-8 lg:max-w-xl'}`} noValidate>
      <Group title="Photo" flat={!!onDone}>
        <PhotoPicker
          current={equipmentImageUrl(keepPath)}
          file={file}
          onPick={setFile}
          onClear={() => {
            setFile(null)
            setKeepPath(null)
          }}
        />
      </Group>
      <Group title="Details" flat={!!onDone}>
        <Field label="Name" maxLength={100} error={formState.errors.name?.message} {...register('name')} />
        <div className="grid grid-cols-2 items-end gap-3">
          <Field label="Category (optional)" maxLength={60} error={formState.errors.category?.message} {...register('category')} />
          <SelectField label="Status" {...register('status')}>
            {Object.entries(EQUIPMENT_STATUS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </SelectField>
          <Field label="Brand (optional)" maxLength={60} error={formState.errors.brand?.message} {...register('brand')} />
          <Field label="Model (optional)" maxLength={60} error={formState.errors.model?.message} {...register('model')} />
        </div>
      </Group>
      <Group title="Public page" flat={!!onDone}>
        <TextAreaField label="Description shown to the public (optional)" maxLength={500} error={formState.errors.public_description?.message} {...register('public_description')} />
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled className={btn('secondary', 'lg', 'opacity-50')}>
            <Sparkle size={20} aria-hidden="true" />
            Write description with AI
          </button>
          <UnderConstruction />
        </div>
        <CheckField label="Show on the public equipment page" {...register('is_public')} />
      </Group>
      {uploadFailed && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't upload the photo. Try again.</p>}
      {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save. Try again.</p>}
      <button type="submit" disabled={busy} className={primaryBtn}>{uploading ? <><Spinner />Uploading photo…</> : save.isPending ? <><Spinner />Saving…</> : id ? 'Save changes' : 'Add equipment'}</button>
    </form>
  )
  if (onDone) return form
  return (
    <PreviewLayout
      label="Preview of this equipment"
      preview={<EquipmentPreview image={picked ?? equipmentImageUrl(keepPath)} name={live.name ?? ''} status={live.status ?? 'AVAILABLE'} category={live.category} brand={live.brand} model={live.model} description={live.public_description} isPublic={live.is_public ?? true} />}
    >
      {form}
    </PreviewLayout>
  )
}

export default function EquipmentEditPage() {
  const { id } = useParams()
  const item = useEquipmentItem(id)

  if (id && item.isPending) return <FormSkeleton fields={5} />
  if (id && item.isError) return <p role="alert">Couldn't load this item</p>
  if (id && !item.data) return <p>This item isn't available.</p>

  const d = item.data
  const initial: Values = d
    ? { name: d.name, category: d.category ?? '', brand: d.brand ?? '', model: d.model ?? '', public_description: d.public_description ?? '', status: d.status, is_public: d.is_public }
    : NEW_EQUIPMENT

  return (
    <>
      <PageHead title={id ? 'Edit equipment' : 'Add equipment'} />
      <EquipmentForm id={id} initial={initial} imagePath={d?.image_path ?? null} />
    </>
  )
}
