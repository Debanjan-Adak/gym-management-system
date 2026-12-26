import { Camera } from '@phosphor-icons/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Avatar } from '@/components/shared/ListCard'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { uploadMemberPhoto } from '@/features/staff/members-api'
import { actionError } from '@/features/staff/staff-api'
import { IMAGE_ACCEPT, imageErrorMessage, prepareImageFile } from '@/lib/image'
import { deleteImage } from '@/lib/media'
import { supabase } from '@/lib/supabase/client'
import { toast } from '@/lib/toast'

/** The owner adds, changes or removes the photo of a trainer or receptionist. Nothing is saved before Save photo. */
export function StaffPhotoSheet({ open, onClose, userId, name, path }: { open: boolean; onClose: () => void; userId: string; name: string; path: string | null | undefined }) {
  const queryClient = useQueryClient()
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!file) return setPreview(null)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  const close = () => { setFile(null); setError(null); onClose() }
  const save = useMutation({
    mutationFn: async (next: File | null) => {
      const key = next ? await uploadMemberPhoto(userId, next) : ''
      const { error: failed } = await supabase.rpc('owner_set_staff_photo', { p_user: userId, p_avatar_path: key })
      if (failed) {
        if (key) await deleteImage(key).catch(() => {}) // the upload nobody points at
        throw failed
      }
      if (path) await deleteImage(path).catch(() => {}) // the replaced photo; the new one is already saved
    },
    onSuccess: async (_, next) => {
      await queryClient.invalidateQueries({ queryKey: ['owner', 'directory'] })
      toast({ tone: 'done', title: next ? 'Photo saved' : 'Photo removed' })
      close()
    },
    onError: (e) => setError(actionError(e, 'That did not save. Try again.')),
  })
  const pick = async (f: File) => {
    setError(null)
    try { setFile(await prepareImageFile(f, { maxSide: 800 })) } catch (e) { setError(imageErrorMessage(e)) }
  }
  return (
    <Sheet open={open} onClose={close} title="Photo">
      <div className="flex flex-col gap-4">
        <div className="self-center">
          {preview ? <img src={preview} alt={`New photo of ${name}`} className="size-32 rounded-full object-cover" /> : <span className="block [&>.avatar]:size-32 [&>.avatar]:text-4xl"><Avatar name={name} path={path} /></span>}
        </div>
        <label className={btn('secondary', 'lg', 'w-full cursor-pointer focus-within:outline-2')}>
          <Camera size={20} weight="fill" aria-hidden="true" />{file || path ? 'Choose another photo' : 'Choose a photo'}
          <input type="file" accept={IMAGE_ACCEPT} className="sr-only" disabled={save.isPending} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void pick(f) }} />
        </label>
        {error && <p role="alert" className="text-base text-[var(--danger)]">{error}</p>}
        <button type="button" disabled={!file || save.isPending} onClick={() => save.mutate(file)} className={btn('primary', 'lg', 'w-full')}>{save.isPending ? <><Spinner />Saving…</> : 'Save photo'}</button>
        {path && !file && <button type="button" disabled={save.isPending} onClick={() => save.mutate(null)} className={btn('secondary', 'lg', 'w-full text-[var(--danger)]')}>Remove photo</button>}
      </div>
    </Sheet>
  )
}
