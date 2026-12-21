import { zodResolver } from '@hookform/resolvers/zod'
import { Image, X } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Field, primaryBtn, SelectField, TextAreaField } from '@/components/shared/Field'
import { IMAGE_ACCEPT, imageErrorMessage, prepareImageFile } from '@/lib/image'
import { toast } from '@/lib/toast'
import { AUDIENCE_LABEL, TYPE_LABEL, useCreatePost, type Audience, type PostType } from './community-api'
import { Spinner } from '@/components/ui/spinner'

const schema = z.object({
  postType: z.enum(['ANNOUNCEMENT', 'OFFER', 'COMMUNITY', 'LOST_FOUND']),
  audience: z.enum(['ALL', 'MEMBERS', 'TRAINERS', 'PUBLIC']),
  title: z.string().trim().min(1, 'Write a title').max(120, 'Keep the title under 120 letters'),
  body: z.string().max(2000, 'Keep the message under 2000 letters'),
  expiresAt: z.string().refine((v) => !v || new Date(v).getTime() > Date.now(), 'Pick a time in the future'),
})
type Values = z.infer<typeof schema>

const STAFF_TYPES: PostType[] = ['ANNOUNCEMENT', 'OFFER', 'COMMUNITY', 'LOST_FOUND']
const MEMBER_TYPES: PostType[] = ['COMMUNITY', 'LOST_FOUND']
const AUDIENCES: Audience[] = ['ALL', 'MEMBERS', 'TRAINERS', 'PUBLIC']

/** Staff post straight away with an optional photo, audience and end time. Only the gym team posts. */
export function PostComposer({ staff, onDone }: { staff: boolean; onDone?: () => void }) {
  const create = useCreatePost()
  const [image, setImage] = useState<File | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const { register, handleSubmit, reset, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { postType: staff ? 'ANNOUNCEMENT' : 'COMMUNITY', audience: 'ALL', title: '', body: '', expiresAt: '' },
  })

  const [photoError, setPhotoError] = useState<string | null>(null)
  const pickImage = async (f: File) => {
    setPhotoError(null)
    try {
      setImage(await prepareImageFile(f, { maxSide: 1600 }))
    } catch (e) {
      setPhotoError(imageErrorMessage(e))
    }
  }

  const preview = useMemo(() => (image ? URL.createObjectURL(image) : null), [image])
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview)
  }, [preview])

  const onSubmit = async (v: Values) => {
    setServerError(null)
    try {
      await create.mutateAsync({
        postType: v.postType,
        audience: staff ? v.audience : 'ALL',
        title: v.title,
        body: v.body.trim(),
        expiresAt: staff && v.expiresAt ? new Date(v.expiresAt).toISOString() : null,
        image: staff ? image : null,
      })
      toast({ tone: 'info', title: staff ? 'Posted' : 'Sent for review', body: staff ? undefined : 'The gym team will check it first.' })
      reset()
      setImage(null)
      onDone?.()
    } catch (e) {
      setServerError(e instanceof Error ? e.message : 'Could not post. Try again.')
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-x-8 gap-y-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:grid-cols-2 lg:p-6">
      <div className="flex flex-col gap-4">
      <SelectField label="Kind of post" {...register('postType')}>
        {(staff ? STAFF_TYPES : MEMBER_TYPES).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
      </SelectField>
      <Field label="Title" maxLength={120} error={formState.errors.title?.message} {...register('title')} />
      <TextAreaField label="Message (optional)" maxLength={2000} error={formState.errors.body?.message} {...register('body')} />
      </div>

      {staff && (
        <div className="flex flex-col gap-4">
          <SelectField label="Who sees it" {...register('audience')}>
            {AUDIENCES.map((a) => <option key={a} value={a}>{AUDIENCE_LABEL[a]}</option>)}
          </SelectField>
          <Field label="Disappears on (optional)" type="datetime-local" error={formState.errors.expiresAt?.message} {...register('expiresAt')} />

          {preview ? (
            <div className="relative w-fit">
              <img src={preview} alt="Chosen photo" className="max-h-56 rounded-[var(--radius-lg)] border object-contain" />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => setImage(null)}
                className="absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-background/90 text-foreground"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <label className="flex min-h-12 w-fit cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">
              <Image size={20} aria-hidden="true" />
              Add a photo
              <input
                type="file"
                accept={IMAGE_ACCEPT}
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) void pickImage(f)
                }}
              />
            </label>
          )}
          {photoError && <p role="alert" className="text-sm text-[var(--danger)]">{photoError}</p>}
        </div>
      )}

      {serverError && <p role="alert" className="text-sm text-[var(--danger)] lg:col-span-2">{serverError}</p>}
      <button type="submit" disabled={formState.isSubmitting} className={`${primaryBtn} lg:col-span-2 lg:justify-self-end`}>
        {formState.isSubmitting ? <><Spinner />Posting…</> : staff ? 'Post now' : 'Send for review'}
      </button>
    </form>
  )
}
