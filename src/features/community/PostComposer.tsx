import { zodResolver } from '@hookform/resolvers/zod'
import { Camera, Image, X } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { touchFirst } from '@/lib/focusField'
import { Field } from '@/components/shared/Field'
import { useUnsaved } from '@/components/shared/Window'
import { Choice, formFoot } from '@/components/shared/FormParts'
import { btn } from '@/components/shared/styles'
import { IMAGE_ACCEPT, imageErrorMessage, prepareImageFile } from '@/lib/image'
import { toast } from '@/lib/toast'
import { TYPE_LABEL, useCreatePost, type Audience, type PostType } from './community-api'
import { KINDS } from './kinds'
import { PhotoNotAttached } from './post-send'
import { PostPhoto } from './PostPhoto'
import { Spinner } from '@/components/ui/spinner'

const schema = z.object({
  title: z.string().trim().min(1, 'Write a title to post').max(120, 'Keep the title under 120 letters'),
  body: z.string().max(2000, 'Keep the message under 2000 letters'),
})
type Values = z.infer<typeof schema>

const AUDIENCES: { value: Audience; label: string }[] = [
  { value: 'ALL', label: 'Members and trainers' }, { value: 'MEMBERS', label: 'Members' }, { value: 'TRAINERS', label: 'Trainers' }, { value: 'PUBLIC', label: 'Everyone and the website' },
]
type Stay = 'keep' | '1' | '7' | '30' | 'date'
const STAYS: { value: Stay; label: string }[] = [
  { value: 'keep', label: 'Until I remove it' }, { value: '1', label: '1 day' }, { value: '7', label: '1 week' }, { value: '30', label: '1 month' }, { value: 'date', label: 'Pick a time' },
]

/** Write a post. The card is the post: it takes the colour of its kind, and the headline, message and photo are written straight onto it.
 *  Who sees it and how long it stays are already set, so a notice needs only a title. Only the gym team posts. */
export function PostComposer({ onDone, initialPhoto }: { onDone: () => void; /** Picked before the window opened. */ initialPhoto?: File }) {
  const create = useCreatePost()
  const [type, setType] = useState<PostType>('ANNOUNCEMENT')
  const [audience, setAudience] = useState<Audience>('ALL')
  const [stay, setStay] = useState<Stay>('keep')
  const [until, setUntil] = useState('')
  const [image, setImage] = useState<File | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Set once the post is up without its photo: from then on only the photo is sent.
  const [postId, setPostId] = useState<string>()
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { title: '', body: '' } })

  const pickImage = async (f: File) => {
    setPhotoError(null)
    try {
      setImage(await prepareImageFile(f, { maxSide: 1600 }))
    } catch (e) {
      setPhotoError(imageErrorMessage(e))
    }
  }
  // Goes through the same checks and resizing as a photo picked in here.
  useEffect(() => { if (initialPhoto) void pickImage(initialPhoto) }, [initialPhoto])
  useUnsaved(formState.isDirty || !!image)
  const preview = useMemo(() => (image ? URL.createObjectURL(image) : null), [image])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const onSubmit = async (v: Values) => {
    setError(null)
    const ends = stay === 'keep' ? null : stay === 'date' ? new Date(until) : new Date(Date.now() + Number(stay) * 86_400_000)
    if (ends && !(ends.getTime() > Date.now())) return setError('Pick a time that is still to come.')
    try {
      await create.mutateAsync({ postType: type, audience, title: v.title, body: v.body.trim(), expiresAt: ends?.toISOString() ?? null, image, postId })
      toast({ tone: 'done', title: 'Posted' })
      onDone()
    } catch (e) {
      if (e instanceof PhotoNotAttached) setPostId(e.postId)
      setError(e instanceof Error ? e.message : 'Could not post. Try again.')
    }
  }

  const k = KINDS.find((x) => x.type === type)!
  const problem = formState.errors.title?.message ?? formState.errors.body?.message ?? photoError ?? error
  const write = 'w-full resize-none bg-transparent text-current outline-none placeholder:text-current placeholder:opacity-70'
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-6">
      <div className={`kit-tone-${k.tone} kit-card flex flex-col gap-3 rounded-[var(--radius-lg)] p-4 transition-colors duration-[var(--dur-move)] focus-within:ring-2 focus-within:ring-ring`}>
        <fieldset disabled={!!postId} className="contents">
        <div role="radiogroup" aria-label="Kind of post" className="grid grid-cols-2 gap-2 lg:flex">
          {KINDS.map((x) => (
            <button key={x.type} type="button" role="radio" aria-checked={type === x.type} onClick={() => setType(x.type)}
              className={`ui-btn flex min-h-16 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-[var(--radius-md)] px-1 text-base font-bold leading-5 lg:min-h-11 lg:flex-row lg:gap-2 lg:rounded-full lg:px-3 ${type === x.type ? 'bg-black text-white' : 'bg-black/10'}`}>
              <x.Icon size={20} weight="fill" aria-hidden="true" className="shrink-0" />{TYPE_LABEL[x.type]}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1 text-base font-bold">
          Title (required)
          {/* The side padding keeps a heavy first or last letter (W, S) clear of the box, which cuts what hangs over. */}
          <textarea rows={1} dir="auto" autoFocus={!touchFirst()} maxLength={120} aria-invalid={!!formState.errors.title} aria-required placeholder={k.headline}
            className={`${write} field-sizing-content px-1 text-2xl! font-black leading-8`} {...register('title')} />
        </label>
        <textarea rows={3} dir="auto" maxLength={2000} aria-label="Message (optional)" placeholder="Say more (optional)" className={`${write} field-sizing-content min-h-24 px-1 text-base leading-6`} {...register('body')} />
        </fieldset>
        {preview ? (
          <PostPhoto key={preview} src={preview} alt="Chosen photo">
            <button type="button" aria-label="Remove photo" onClick={() => setImage(null)} className="absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-black text-white">
              <X size={20} weight="bold" aria-hidden="true" />
            </button>
          </PostPhoto>
        ) : (
          <div className="flex flex-wrap gap-2">
            <PhotoPick label="Take a photo" Icon={Camera} capture="environment" onFile={pickImage} className="lg:hidden" />
            <PhotoPick label="Add a photo" Icon={Image} onFile={pickImage} />
          </div>
        )}
      </div>

      {!postId && (
        <>
          <Choice label="Who sees it" value={audience} options={AUDIENCES} onChange={setAudience} />
          <div className="flex flex-col gap-4">
            <Choice label="How long it stays" value={stay} options={STAYS} onChange={setStay} />
            {stay === 'date' && <Field label="Remove it on" type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} />}
          </div>
        </>
      )}

      <div className={formFoot}>
        {problem && <p role="alert" className="text-base text-[var(--danger)]">{problem}</p>}
        <button type="submit" disabled={formState.isSubmitting || (!!postId && !image)} className={btn('primary', 'cta', 'w-full')}>
          {formState.isSubmitting ? <><Spinner />Posting…</> : postId ? 'Try the photo again' : 'Post'}
        </button>
      </div>
    </form>
  )
}

/** A camera or gallery button. The label opens the picker in the same tap; cancelling it does nothing. */
export function PhotoPick({ label, Icon, capture, onFile, className = '', iconOnly }: { label: string; Icon: typeof Camera; capture?: 'environment'; onFile: (f: File) => void; className?: string; /** The bare icon, as in the new post bar. */ iconOnly?: boolean }) {
  return (
    <label title={iconOnly ? label : undefined} className={`ui-btn flex h-11 cursor-pointer items-center justify-center rounded-full focus-within:ring-2 ${iconOnly ? 'w-11 shrink-0 hover:bg-foreground/10 focus-within:ring-ring' : 'w-fit gap-2 bg-black/10 px-4 text-base font-bold focus-within:ring-black'} ${className}`}>
      <Icon size={iconOnly ? 24 : 20} weight="fill" aria-hidden="true" />{iconOnly ? null : label}
      <input type="file" accept={IMAGE_ACCEPT} capture={capture} aria-label={label} className="sr-only" onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) onFile(f)
      }} />
    </label>
  )
}
