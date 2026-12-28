import { ImageSquare, X } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import { Dropdown } from '@/components/shared/Dropdown'
import { Field, primaryBtn, TextAreaField } from '@/components/shared/Field'
import { btn } from '@/components/shared/styles'
import { useUnsaved, Window } from '@/components/shared/Window'
import { Spinner } from '@/components/ui/spinner'
import { IMAGE_ACCEPT, imageErrorMessage, prepareImage } from '@/lib/image'
import { callFunction } from '@/lib/supabase/functions'
import { toast } from '@/lib/toast'
import { usePresence } from '@/lib/usePresence'
import { feedbackPayload, MAX_DETAILS, MAX_PLACE } from './payload'
import { placesFor, placeValue, roleOf, SOMEWHERE } from './places'

// As a data URL a picture grows by a third, and the whole of it must stay under 1.5 MB.
const SHOT_BYTES = 1.1 * 1024 * 1024

const dataUrl = (blob: Blob) => new Promise<string>((ok, fail) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result))
  r.onerror = () => fail(r.error)
  r.readAsDataURL(blob)
})

function Dirty({ on }: { on: boolean }) { useUnsaved(on); return null }

function Form({ open, onClose, from }: { open: boolean; onClose: () => void; from: string }) {
  const { pathname } = useLocation()
  const role = roleOf(pathname)
  const [place, setPlace] = useState(() => placeValue(role, from))
  const [own, setOwn] = useState('')
  const [details, setDetails] = useState('')
  const [screenshot, setScreenshot] = useState<string | null>(null)
  const [problem, setProblem] = useState('')

  const send = useMutation({
    mutationFn: async (body: NonNullable<ReturnType<typeof feedbackPayload>>) => {
      const { data } = await callFunction<{ success?: boolean; error?: string }>('send-feedback', { asUser: true, body })
      if (!data.success) throw new Error(data.error ?? '')
    },
    onSuccess: () => { toast({ tone: 'done', title: 'Thanks, we got it' }); onClose() },
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const body = feedbackPayload({ role, place, own, details, pathname, screenshot })
    setProblem(body ? '' : place === SOMEWHERE && !own.trim() ? 'Say where it happened.' : 'Say what happened.')
    if (body) send.mutate(body)
  }
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setProblem('')
    try {
      setScreenshot(await dataUrl(await prepareImage(file, { maxBytes: SHOT_BYTES })))
    } catch (err) {
      setProblem(imageErrorMessage(err))
    }
  }
  const failed = send.isError ? send.error.message || 'Couldn’t send it. Try again.' : ''

  return (
    <Window open={open} onClose={onClose} title="Send feedback">
      <Dirty on={!send.isSuccess && !!(details.trim() || own.trim() || screenshot)} />
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="odl-field">
          <span className="odl-name" aria-hidden="true">Where did it happen?</span>
          <div className="rounded-full border border-[var(--border-strong)] px-3 [&>div]:w-full [&>div>button]:h-12 [&>div>button]:w-full [&>div>button]:justify-between">
            <Dropdown label="Where did it happen?" value={place} options={placesFor(role)} onChange={setPlace} />
          </div>
        </div>
        {place === SOMEWHERE && <Field label="Where was it?" name="feedback-where" maxLength={MAX_PLACE} value={own} onChange={(e) => setOwn(e.target.value)} />}
        <TextAreaField label="What happened?" name="feedback-details" required maxLength={MAX_DETAILS} value={details} onChange={(e) => setDetails(e.target.value)} />
        {screenshot ? (
          <div className="flex items-center gap-3">
            <img src={screenshot} alt="Your screenshot" className="max-h-24 rounded-[var(--radius-md)] border" />
            <button type="button" onClick={() => setScreenshot(null)} aria-label="Remove screenshot" className={btn('quiet', 'icon')}><X weight="bold" aria-hidden="true" /></button>
          </div>
        ) : (
          <label className={btn('secondary', 'lg', 'kit-press cursor-pointer self-start focus-within:outline-2 focus-within:outline-[var(--focus)]')}>
            <ImageSquare weight="fill" aria-hidden="true" />Add a screenshot
            <input type="file" accept={IMAGE_ACCEPT} className="sr-only" onChange={(e) => void pick(e)} />
          </label>
        )}
        {(problem || failed) && <p role="alert" className="text-base text-[var(--danger)]">{problem || failed}</p>}
        <button type="submit" disabled={send.isPending} className={primaryBtn}>{send.isPending ? <><Spinner />Sending…</> : 'Send feedback'}</button>
      </form>
    </Window>
  )
}

/** The feedback window for every role. `from` is the page to have already chosen. */
export function FeedbackSheet({ open, onClose, from }: { open: boolean; onClose: () => void; from: string }) {
  // Kept while it slides out, then dropped, so the next one starts empty.
  const { mounted } = usePresence(open, '--dur-sheet-out')
  return mounted ? <Form open={open} onClose={onClose} from={from} /> : null
}
