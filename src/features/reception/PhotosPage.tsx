import { Camera } from '@phosphor-icons/react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { SearchField, STICKY_PAGE } from '@/components/shared/SearchField'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { Unavailable } from '@/components/shared/Unavailable'
import { Spinner } from '@/components/ui/spinner'
import { imageErrorMessage, prepareImageFile } from '@/lib/image'
import { deleteImage, uploadImage } from '@/lib/media'
import { supabase } from '@/lib/supabase/client'
import { fetchAll } from '@/lib/supabase/fetchAll'
import { toast } from '@/lib/toast'
import { useWide } from '@/lib/useWide'
import { idLabel, useFingerprintIds, useMemberDirectory, type DirectoryRow } from '../staff/members-api'
import { searchMembers } from '../staff/member-search'
import { keptUpload, missingPhoto, nextAfter } from './photo-queue'
import { usePhotoInput } from './usePhotoInput'

/** The directory has no sign-up date, so it is read for the people without a photo. */
function useJoined() {
  return useQuery({
    queryKey: ['staff', 'joined-without-photo'],
    queryFn: async () => {
      const rows = await fetchAll((a, b) => supabase.from('profiles').select('id, created_at').is('avatar_path', null).order('id').range(a, b))
      return new Map(rows.map((r) => [r.id, r.created_at]))
    },
  })
}

const nameOf = (m: DirectoryRow) => m.full_name ?? m.email ?? 'Member'

/** Members with no photo, newest first: tap one, take it, and the next one is up. */
export default function PhotosPage() {
  const directory = useMemberDirectory()
  const joined = useJoined()
  const ids = useFingerprintIds().data
  const [q, setQ] = useState('')
  // Kept out of the list as soon as they are saved, without waiting for the directory to come back.
  const [done, setDone] = useState<ReadonlySet<string>>(new Set())
  const [current, setCurrent] = useState<string | null>(null)

  const missing = useMemo(() => missingPhoto(directory.data ?? [], joined.data ?? new Map()).filter((m) => !done.has(m.user_id)), [directory.data, joined.data, done])
  const shown = searchMembers(q, missing, (m) => ({ name: nameOf(m), phone: m.phone, ids: ids?.get(m.user_id) }))
  const paged = usePaged(shown)
  const person = missing.find((m) => m.user_id === current)

  const shot = useShot()
  const input = usePhotoInput((f) => void shot.take(f))
  const open = (id: string) => { shot.clear(); setCurrent(id); input.camera() }
  const save = async () => {
    if (!person || !(await shot.save(person.user_id))) return
    toast({ tone: 'done', title: `Photo saved for ${nameOf(person)}` })
    const next = nextAfter(shown.map((m) => m.user_id), person.user_id)
    setDone((d) => new Set(d).add(person.user_id))
    shot.clear()
    setCurrent(next)
    // Allowed only while the tap on "Use photo" still counts; after that the button on screen does it.
    if (next) input.camera()
  }

  const failed = directory.isLoadingError ? directory : joined.isLoadingError ? joined : null
  return (
    <>
      <PageHead title="Take photos" />
      {input.inputs}
      {failed ? <Unavailable error={failed.error} onRetry={() => void failed.refetch()} /> : (
        <>
          <div className={`${STICKY_PAGE} mb-2`}><SearchField value={q} onChange={setQ} label="Name or ID" className="lg:w-80" /></div>
          <RowGroup title="Without a photo" count={shown.length} loading={directory.isPending || joined.isPending} empty={q.trim() ? 'No one matches' : 'Everyone has a photo'}>
            {paged.rows.map((m) => (
              <Row key={m.user_id} title={nameOf(m)} line={idLabel(ids?.get(m.user_id))} avatar={<Avatar name={nameOf(m)} />} onClick={() => open(m.user_id)} />
            ))}
          </RowGroup>
          <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
        </>
      )}
      <Sheet open={!!person} onClose={() => { if (!shot.saving) { shot.clear(); setCurrent(null) } }} title={person ? nameOf(person) : 'Photo'}>
        <Shot shot={shot} input={input} onUse={() => void save()} />
      </Sheet>
    </>
  )
}

/** One picture on its way: taken, looked at, saved. A failed save keeps it. */
function useShot() {
  const qc = useQueryClient()
  const [blob, setBlob] = useState<Blob | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [kept] = useState(() => keptUpload((b, member) => uploadImage('member', b, member), deleteImage))
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  const set = (next: Blob | null) => { setBlob(next); setError(null) }
  return {
    url, saving, error,
    async take(file: File) {
      try {
        const next = await prepareImageFile(file, { maxSide: 800 })
        kept.set(next)
        set(next)
      } catch (e) {
        setError(imageErrorMessage(e))
      }
    },
    /** Forgets the picture on screen. A saved one stays; `kept` only removes what was never used. */
    clear() { set(null) },
    async save(member: string) {
      setSaving(true)
      setError(null)
      try {
        const path = await kept.key(member)
        const { error: failed } = await supabase.rpc('staff_set_member_photo', { p_member: member, p_path: path })
        if (failed) throw failed
        kept.used()
        void qc.invalidateQueries({ queryKey: ['staff', 'directory'] })
        return true
      } catch {
        setError('The photo did not save.')
        return false
      } finally {
        setSaving(false)
      }
    },
  }
}

function Shot({ shot, input, onUse }: { shot: ReturnType<typeof useShot>; input: ReturnType<typeof usePhotoInput>; onUse: () => void }) {
  const wide = useWide()
  return (
    <div className="flex flex-col gap-4">
      {shot.url && <img src={shot.url} alt="The photo just taken" className="max-h-[50dvh] w-full rounded-[var(--radius-lg)] object-contain" />}
      {shot.error && <p role="alert" className="text-base text-[var(--danger)]">{shot.error}</p>}
      {shot.url ? (
        <div className="flex flex-col gap-2">
          <button type="button" disabled={shot.saving} onClick={onUse} className={btn('primary', 'cta', 'w-full')}>{shot.saving ? <><Spinner />Saving…</> : shot.error ? 'Try again' : 'Use photo'}</button>
          <button type="button" disabled={shot.saving} onClick={wide ? input.gallery : input.camera} className={btn('secondary', 'cta', 'w-full')}>Retake</button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <button type="button" onClick={wide ? input.gallery : input.camera} className={btn('primary', 'cta', 'w-full')}><Camera weight="fill" aria-hidden="true" />{wide ? 'Choose photo' : 'Take photo'}</button>
          {!wide && <button type="button" onClick={input.gallery} className={btn('quiet', 'lg', 'w-full')}>Choose from phone</button>}
        </div>
      )}
    </div>
  )
}
