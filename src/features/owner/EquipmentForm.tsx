import { Photo } from '@/components/shared/Photo'
import { zodResolver } from '@hookform/resolvers/zod'
import { Camera, X } from '@phosphor-icons/react'
import { IMAGE_ACCEPT, imageErrorMessage, prepareImageFile } from '@/lib/image'
import { equipmentImageUrl } from '@/features/public/api'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Field, TextAreaField } from '@/components/shared/Field'
import { Choice, formFoot, Toggle } from '@/components/shared/FormParts'
import { useUnsaved } from '@/components/shared/Window'
import { changed } from '@/lib/changed'
import { useSaveEquipment } from './api'
import { uploadEquipmentImage } from './media-api'
import { Spinner } from '@/components/ui/spinner'
import { EQUIPMENT_STATUS, type EquipmentStatus } from './equipment-status'
import { btn } from '@/components/shared/styles'
import { toast } from '@/lib/toast'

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

/** Photo of the item, as large as the form: tap it to take one or pick another. Shown at once, uploaded on save. */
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
    <div className="flex flex-col gap-2">
      <div className="relative">
        <label className={`kit-tone-ink kit-card kit-openable relative flex w-full cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-[var(--radius-lg)] text-base font-bold focus-within:ring-2 focus-within:ring-ring ${shown ? 'aspect-[16/9]' : 'h-32'}`}>
          {shown && <Photo src={shown} alt="Equipment photo" className="absolute inset-0 size-full object-cover" />}
          <span className={shown ? 'absolute bottom-3 left-3 flex h-11 items-center gap-2 rounded-full bg-black px-4 text-white' : 'flex flex-col items-center gap-2'}>
            {reading ? <Spinner /> : <Camera size={shown ? 20 : 32} weight="fill" aria-hidden="true" />}
            {reading ? 'Reading photo…' : shown ? 'Change photo' : 'Add a photo'}
          </span>
          <input type="file" accept={IMAGE_ACCEPT} className="sr-only" onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void pick(f)
          }} />
        </label>
        {shown && <button type="button" aria-label="Remove photo" onClick={onClear} className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-black text-white"><X size={20} weight="bold" aria-hidden="true" /></button>}
      </div>
      {error && <p role="alert" className="text-base text-[var(--danger)]">{error}</p>}
    </div>
  )
}

export const NEW_EQUIPMENT: Values = { name: '', category: '', brand: '', model: '', public_description: '', status: 'AVAILABLE', is_public: true }

/** Add or change a machine, inside a window. A name is enough; the rest can wait. */
export function EquipmentForm({ id, initial, imagePath, onDone }: { id?: string; initial: Values; imagePath: string | null; onDone: () => void }) {
  const save = useSaveEquipment(id)
  // `values`: a form opened on cached data takes the fresh row when it arrives, but keeps what was typed. Without it the untouched form would count as edited.
  const { register, handleSubmit, formState, control, setValue } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial, values: initial, resetOptions: { keepDirtyValues: true } })
  const live = useWatch({ control })
  const [file, setFile] = useState<File | null>(null)
  const [cleared, setCleared] = useState(false)
  const keepPath = cleared ? null : imagePath
  const [uploading, setUploading] = useState(false)
  const [uploadFailed, setUploadFailed] = useState(false)
  const dirty = changed(initial, live) || !!file || (cleared && !!imagePath)
  useUnsaved(dirty)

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
      { onSuccess: () => { toast({ tone: 'done', title: id ? 'Saved' : 'Equipment added' }); onDone() } },
    )
  }
  const busy = uploading || save.isPending

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
      <PhotoPicker current={equipmentImageUrl(keepPath)} file={file} onPick={setFile} onClear={() => { setFile(null); setCleared(true) }} />
      <Field label="Name" maxLength={100} placeholder="Treadmill" error={formState.errors.name?.message} {...register('name')} />
      <Choice label="State" value={live.status ?? initial.status} onChange={(v) => setValue('status', v, { shouldDirty: true })}
        options={(Object.keys(EQUIPMENT_STATUS) as EquipmentStatus[]).map((value) => ({ value, label: EQUIPMENT_STATUS[value] }))} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Category (optional)" maxLength={60} placeholder="Cardio" error={formState.errors.category?.message} {...register('category')} />
        <Field label="Brand (optional)" maxLength={60} error={formState.errors.brand?.message} {...register('brand')} />
        <Field label="Model (optional)" maxLength={60} error={formState.errors.model?.message} {...register('model')} />
      </div>
      <div className="kit-tone-ink kit-card flex flex-col gap-4 rounded-[var(--radius-md)] p-4">
        <Toggle label="On the website" note={live.is_public ? 'Visitors can see it' : 'Only staff see it'} on={!!live.is_public} onChange={(v) => setValue('is_public', v, { shouldDirty: true })} />
        {live.is_public && <TextAreaField label="Description for visitors (optional)" rows={3} maxLength={500} error={formState.errors.public_description?.message} {...register('public_description')} />}
      </div>
      <div className={formFoot}>
        {uploadFailed && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t upload the photo. Try again.</p>}
        {save.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save. Try again.</p>}
        <button type="submit" disabled={busy || (!!id && !dirty)} className={btn('primary', 'cta', 'w-full')}>{uploading ? <><Spinner />Uploading photo…</> : save.isPending ? <><Spinner />Saving…</> : id ? 'Save changes' : 'Add equipment'}</button>
      </div>
    </form>
  )
}
