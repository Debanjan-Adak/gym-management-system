import { Star } from '@phosphor-icons/react'
import { useState } from 'react'
import { formatDate } from '@/lib/format'
import { useComplaintAction, useRateComplaintAction, useSetComplaintAction } from './complaints-api'

const textarea = 'rounded-md border border-[var(--border-strong)] bg-background px-3 py-3 text-base'
const RATING_WORD = ['', 'Very bad', 'Bad', 'Okay', 'Good', 'Very good']

function Stars({ value, size = 20 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5 text-accent" aria-label={`${value} of 5 stars`} role="img">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} weight={n <= value ? 'fill' : 'regular'} aria-hidden="true" />
      ))}
    </span>
  )
}

/** Owner, under Manage: write what was done. The member then rates it. */
export function OwnerActionTaken({ id }: { id: string }) {
  const action = useComplaintAction(id)
  const save = useSetComplaintAction(id)
  const [draft, setDraft] = useState<string | null>(null)
  const a = action.data
  const text = draft ?? a?.action_taken ?? ''
  const changed = text.trim() !== '' && text.trim() !== (a?.action_taken ?? '')

  return (
    <div className="mt-5 flex flex-col gap-2 border-t pt-4">
      <label htmlFor="action-taken" className="text-sm text-muted-foreground">Action taken</label>
      <textarea
        id="action-taken"
        rows={3}
        maxLength={2000}
        placeholder="What did you do about it?"
        value={text}
        onChange={(e) => setDraft(e.target.value)}
        className={textarea}
      />
      <button
        type="button"
        disabled={!changed || save.isPending}
        onClick={() => save.mutate(text, { onSuccess: () => setDraft(null) })}
        className="h-12 rounded-full bg-accent px-6 font-semibold text-accent-foreground disabled:opacity-50"
      >
        {save.isPending ? 'Saving…' : a?.action_taken ? 'Update action' : 'Save action'}
      </button>
      {save.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't save. Try again.</p>}
      {a?.action_taken && (
        <div className="mt-1 text-sm">
          {a.satisfaction_rating ? (
            <>
              <p className="flex items-center gap-2">
                Member's rating: <Stars value={a.satisfaction_rating} /> <span className="font-semibold">{RATING_WORD[a.satisfaction_rating]}</span>
              </p>
              {a.satisfaction_note && <p className="mt-1 whitespace-pre-wrap rounded-lg bg-secondary p-3">{a.satisfaction_note}</p>}
            </>
          ) : (
            <p className="text-muted-foreground">Saved {a.action_taken_at ? formatDate(a.action_taken_at) : ''}. Waiting for the member to rate it.</p>
          )}
          {changed && a.satisfaction_rating && <p className="mt-1 text-xs text-[var(--text-faint)]">Saving a new action clears this rating, so the member can rate again.</p>}
        </div>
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
    <section aria-labelledby="action" className="mt-5 rounded-[var(--radius-lg)] border bg-card p-4">
      <h2 id="action" className="text-lg font-extrabold">What the gym did</h2>
      {a.action_taken_at && <p className="text-xs text-muted-foreground">{formatDate(a.action_taken_at)}</p>}
      <p className="mt-2 whitespace-pre-wrap">{a.action_taken}</p>

      {rated ? (
        <div className="mt-4 border-t pt-4 text-sm">
          <p className="flex items-center gap-2">{mine ? 'Your rating:' : 'Rating:'} <Stars value={rated} /> <span className="font-semibold">{RATING_WORD[rated]}</span></p>
          {a.satisfaction_note && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{a.satisfaction_note}</p>}
        </div>
      ) : mine ? (
        <form
          className="mt-4 flex flex-col gap-3 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (pick) rate.mutate({ rating: pick, note })
          }}
        >
          <p id="rate-label" className="font-semibold">Are you happy with this?</p>
          <div role="radiogroup" aria-labelledby="rate-label" className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={pick === n}
                aria-label={`${n} of 5, ${RATING_WORD[n]}`}
                onClick={() => setPick(n)}
                className="grid size-12 place-items-center rounded-full text-accent hover:bg-foreground/10"
              >
                <Star size={32} weight={n <= value ? 'fill' : 'regular'} aria-hidden="true" />
              </button>
            ))}
            {pick && <span className="ml-2 text-sm font-semibold">{RATING_WORD[pick]}</span>}
          </div>
          <label htmlFor="rate-note" className="text-sm text-muted-foreground">Anything to add? (optional)</label>
          <textarea id="rate-note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className={textarea} />
          {rate.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't send your rating. Try again.</p>}
          <button type="submit" disabled={!pick || rate.isPending} className="h-12 rounded-full bg-accent px-6 font-semibold text-accent-foreground disabled:opacity-50">
            {rate.isPending ? 'Sending…' : 'Send rating'}
          </button>
        </form>
      ) : null}
    </section>
  )
}
