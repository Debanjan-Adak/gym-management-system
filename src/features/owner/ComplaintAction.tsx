import { Star } from '@phosphor-icons/react'
import { useState, type ReactNode } from 'react'
import { shortDate } from '@/lib/short'
import { useComplaintAction, useRateComplaintAction, useSetComplaintAction } from './complaints-api'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'
import { TextAreaField } from '@/components/shared/Field'

const RATING_WORD = ['', 'Very bad', 'Bad', 'Okay', 'Good', 'Very good']

// A grey bar like a list row, for blocks that are not list items.
const Bar = ({ children }: { children: ReactNode }) => <div className="rounded-[1.25rem] bg-[var(--surface-2)] px-3 py-3">{children}</div>

function Stars({ value, size = 20 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex gap-1 text-accent" aria-label={`${value} of 5 stars`} role="img">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} weight={n <= value ? 'fill' : 'regular'} aria-hidden="true" />
      ))}
    </span>
  )
}

/** The member's rating of what was done, as one bar: stars and the word, then their note. */
function RatingBar({ value, note, label }: { value: number; note?: string | null; label: string }) {
  return (
    <Bar>
      <div className="flex items-center justify-between gap-3">
        <p className="font-bold">{label}</p>
        <span className="flex items-center gap-2"><Stars value={value} /><span className="text-sm font-semibold">{RATING_WORD[value]}</span></span>
      </div>
      {note && <p className="mt-2 whitespace-pre-wrap text-base">{note}</p>}
    </Bar>
  )
}

/** Owner, under the status: write what was done, and close the complaint in the same tap. The member then rates it. */
export function OwnerActionTaken({ id, onResolve }: { id: string; onResolve?: () => void }) {
  const action = useComplaintAction(id)
  const save = useSetComplaintAction(id)
  const [draft, setDraft] = useState<string | null>(null)
  const a = action.data
  const text = draft ?? a?.action_taken ?? ''
  const changed = text.trim() !== '' && text.trim() !== (a?.action_taken ?? '')

  return (
    <div className="flex flex-col gap-3">
      <TextAreaField
        label="What did you do?"
        id="action-taken"
        rows={3}
        maxLength={2000}
        placeholder="The member sees this"
        value={text}
        onChange={(e) => setDraft(e.target.value)}
      />
      {onResolve && (
        <button
          type="button"
          disabled={!text.trim() || save.isPending}
          onClick={() => (changed ? save.mutate(text, { onSuccess: () => { setDraft(null); onResolve() } }) : onResolve())}
          className={btn('primary', 'lg')}
        >
          {save.isPending ? <><Spinner />Saving…</> : changed ? 'Save and mark resolved' : 'Mark resolved'}
        </button>
      )}
      {(changed || !onResolve) && (
        <button type="button" disabled={!changed || save.isPending} onClick={() => save.mutate(text, { onSuccess: () => setDraft(null) })} className={btn('secondary', 'lg')}>Save only</button>
      )}
      {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save. Try again.</p>}
      {a?.action_taken && (
        a.satisfaction_rating
          ? <RatingBar value={a.satisfaction_rating} note={a.satisfaction_note} label="Member's rating" />
          : <p className="text-sm text-muted-foreground">Not rated yet</p>
      )}
    </div>
  )
}

/** Member's complaint page: what the gym did, and (for the author) a 1-5 star rating. */
export function MemberActionTaken({ id, mine }: { id: string; mine: boolean }) {
  const action = useComplaintAction(id)
  const rate = useRateComplaintAction(id)
  const [pick, setPick] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const a = action.data
  if (!a?.action_taken) return null

  const rated = a.satisfaction_rating
  const value = pick ?? 0

  return (
    <section aria-labelledby="action" className="rounded-[var(--radius-lg)] bg-[var(--surface)] p-3">
      <div className="flex items-baseline justify-between gap-3 px-1 pb-3 pt-1">
        <h2 id="action" className="text-lg font-extrabold leading-none">What the gym did</h2>
        {a.action_taken_at && <p className="text-sm font-medium text-[var(--text-muted)]">{shortDate(a.action_taken_at)}</p>}
      </div>
      <div className="flex flex-col gap-2">
        <Bar><p className="whitespace-pre-wrap text-base">{a.action_taken}</p></Bar>

        {rated ? (
          <RatingBar value={rated} note={a.satisfaction_note} label={mine ? 'Your rating' : 'Rating'} />
        ) : mine ? (
          <Bar>
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault()
                if (pick) rate.mutate({ rating: pick, note })
              }}
            >
              <p id="rate-label" className="font-bold">Are you happy with this?</p>
              <div role="radiogroup" aria-labelledby="rate-label" className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={pick === n}
                    aria-label={`${n} of 5, ${RATING_WORD[n]}`}
                    onClick={() => setPick(n)}
                    className={btn('quiet', 'icon', 'text-accent size-12')}
                  >
                    <Star size={32} weight={n <= value ? 'fill' : 'regular'} aria-hidden="true" />
                  </button>
                ))}
                {pick && <span className="ml-2 text-sm font-semibold">{RATING_WORD[pick]}</span>}
              </div>
              <TextAreaField label="Anything to add? (optional)" id="rate-note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
              {rate.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't send your rating. Try again.</p>}
              <button type="submit" disabled={!pick || rate.isPending} className={btn('primary', 'lg')}>
                {rate.isPending ? <><Spinner />Sending…</> : 'Send rating'}
              </button>
            </form>
          </Bar>
        ) : null}
      </div>
    </section>
  )
}
