import { Barbell, BowlFood, ForkKnife, type Icon } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { UnderConstruction } from '@/components/shared/UnderConstruction'
import { formatAgo, formatDateTime } from '@/lib/format'
import { supabase } from '@/lib/supabase/client'
import { useUserId } from './api'

// Workouts your trainer has sent. You confirm that you did the session, or dispute it with a comment.

function useMyWorkouts() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'workouts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id, title, session_date, trainer_notes, workout_exercises(id, exercise_order, exercise_name, sets, reps, weight_kg), workout_confirmations(response, member_comment)')
        .eq('status', 'SUBMITTED')
        .order('session_date', { ascending: false })
        .limit(50)
      if (error) throw error
      return data
    },
  })
}

function useRespond() {
  const userId = useUserId()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, response, comment }: { id: string; response: 'CONFIRMED' | 'DISPUTED'; comment: string }) => {
      const { error } = await supabase.from('workout_confirmations').insert({ workout_session_id: id, member_user_id: userId, response, member_comment: comment || null })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['member', userId, 'workouts'] }),
  })
}

function Respond({ id }: { id: string }) {
  const respond = useRespond()
  const [disputing, setDisputing] = useState(false)
  const [comment, setComment] = useState('')
  const btn = 'h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50'
  return (
    <div className="flex flex-col gap-2">
      {!disputing ? (
        <div className="flex gap-2">
          <button type="button" disabled={respond.isPending} onClick={() => respond.mutate({ id, response: 'CONFIRMED', comment: '' })} className="h-10 rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground disabled:opacity-50">
            {respond.isPending ? 'Saving…' : 'I did this'}
          </button>
          <button type="button" onClick={() => setDisputing(true)} className={btn}>Not right</button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (comment.trim().length >= 3) respond.mutate({ id, response: 'DISPUTED', comment: comment.trim() })
          }}
        >
          <input aria-label="What was different" placeholder="What was different?" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={300} className="h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-4 text-base" />
          <div className="flex gap-2">
            <button type="submit" disabled={comment.trim().length < 3 || respond.isPending} className="h-10 rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground disabled:opacity-50">Send</button>
            <button type="button" onClick={() => setDisputing(false)} className={btn}>Back</button>
          </div>
        </form>
      )}
      {respond.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn&apos;t save. Try again.</p>}
    </div>
  )
}

// AI features are not built yet (owner decision): each shows the Under construction sticker and what it will do. No sample content.
function Soon({ Icon, title, line }: { Icon: Icon; title: string; line: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-dashed bg-card p-4 lg:p-5">
      <UnderConstruction />
      <div className="flex items-start gap-3">
        <Icon size={22} className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div>
          <h2 className="text-lg font-extrabold leading-tight">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{line}</p>
        </div>
      </div>
    </div>
  )
}

function ComingLater() {
  return (
    <section aria-label="Coming later" className="mt-6 grid gap-[var(--tile-gap)] lg:grid-cols-3">
      <Soon Icon={Barbell} title="Monthly AI workout plan" line="1 diet chart + 1 workout plan each month" />
      <Soon Icon={BowlFood} title="Monthly AI diet chart" line="1 diet chart + 1 workout plan each month" />
      <Soon Icon={ForkKnife} title="Meal log & nutrition check" line="Log 4 meals a day for a nutrition check" />
    </section>
  )
}

export default function WorkoutsPage() {
  const query = useMyWorkouts()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Workouts</h1>
      <QueryList query={query} emptyTitle="No workouts yet" emptyHint="Workouts your trainer sends show up here.">
        {(rows) => (
          <ListCard>
            {rows.map((w) => {
              const response = w.workout_confirmations[0]?.response
              return (
                <ListItem
                  key={w.id}
                  avatar={<Avatar><Barbell size={22} /></Avatar>}
                  who={w.title ?? 'Workout'}
                  aside={response ? <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">{response === 'CONFIRMED' ? 'Confirmed' : 'Disputed'}</span> : undefined}
                  date={formatDateTime(w.session_date)}
                  ago={formatAgo(w.session_date)}
                  content={
                    <>
                      <ul className="flex flex-col gap-0.5">
                        {[...w.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order).map((e) => (
                          <li key={e.id}>{e.exercise_name}{e.sets ? ` · ${e.sets} x ${e.reps ?? '?'}` : ''}{e.weight_kg ? ` · ${e.weight_kg} kg` : ''}</li>
                        ))}
                      </ul>
                      {w.trainer_notes && <p className="mt-2 text-muted-foreground">{w.trainer_notes}</p>}
                    </>
                  }
                >
                  {!response && <Respond id={w.id} />}
                </ListItem>
              )
            })}
          </ListCard>
        )}
      </QueryList>
      <ComingLater />
    </>
  )
}
