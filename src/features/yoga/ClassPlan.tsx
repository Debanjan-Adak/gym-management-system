import { useState } from 'react'
import { TextAreaField } from '@/components/shared/Field'
import { btn } from '@/components/shared/styles'
import { useUnsaved, Window } from '@/components/shared/Window'
import { todayIST } from '@/features/member/dates'
import { Spinner } from '@/components/ui/spinner'
import { classDay, useSetAgenda, useYogaWeekend } from './yoga-api'

type Day = NonNullable<ReturnType<typeof useYogaWeekend>['data']>[number]
const MAX = 300

function AgendaForm({ day, onClose }: { day: Day; onClose: () => void }) {
  const saved = day.agenda ?? ''
  const [text, setText] = useState(saved)
  const save = useSetAgenda()
  const dirty = text.trim() !== saved
  useUnsaved(dirty)
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save.mutate({ date: day.class_date, agenda: text }, { onSuccess: onClose }) }}>
      <div className="flex flex-col gap-1">
        <TextAreaField id="agenda" label="Agenda (optional)" maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} />
        <p className="text-base text-muted-foreground tabular-nums">{MAX - text.length} characters left</p>
      </div>
      {save.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save. Try again.</p>}
      <button type="submit" disabled={!dirty || save.isPending} className={btn('primary', 'lg')}>
        {save.isPending ? <><Spinner />Saving…</> : 'Save'}
      </button>
    </form>
  )
}

/** A yoga trainer's two class days: how many are coming, and the agenda. */
export function ClassPlan() {
  const weekend = useYogaWeekend()
  const [editing, setEditing] = useState<Day | null>(null)
  const close = () => setEditing(null)
  return (
    <section aria-label="Yoga classes" aria-busy={weekend.isPending || undefined} className="kit-tone-ink kit-card kit-enter flex flex-col gap-4 rounded-[var(--radius-lg)] p-4">
      <h2 className="text-lg font-black leading-6">Yoga classes</h2>
      {weekend.isError ? (
        <div role="alert">
          <p className="text-base">Couldn’t load the classes.</p>
          <button type="button" onClick={() => void weekend.refetch()} className={btn('secondary', 'md', 'mt-4')}>Try again</button>
        </div>
      ) : weekend.isPending ? <div className="skeleton h-32 rounded-[var(--radius-md)]" /> : (
        <ul className="grid gap-6 sm:grid-cols-2">
          {weekend.data.map((d) => {
            const label = classDay(d.class_date, todayIST())
            return (
              <li key={d.class_date} className="flex min-w-0 flex-col items-start gap-2">
                <p className="text-base font-bold">{label.day} <span className="kit-note font-medium">{label.date}</span></p>
                {d.closed ? <p className="kit-note text-base">Closed</p> : (
                  <p className="flex items-baseline gap-2"><span className="dot-num text-5xl">{d.coming ?? '–'}</span><span className="text-base font-bold">coming</span></p>
                )}
                {d.agenda && <p className="whitespace-pre-line break-words text-base">{d.agenda}</p>}
                {!d.closed && (
                  <button type="button" aria-haspopup="dialog" aria-label={`${d.agenda ? 'Edit' : 'Add'} agenda for ${label.day}, ${label.date}`} onClick={() => setEditing(d)} className={btn('secondary', 'lg', 'mt-auto ring-1 ring-inset ring-[var(--border-strong)]')}>
                    {d.agenda ? 'Edit agenda' : 'Add agenda'}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Window open={!!editing} onClose={close} title={editing ? `Agenda, ${classDay(editing.class_date, todayIST()).day}` : 'Agenda'}>
        {editing && <AgendaForm day={editing} onClose={close} />}
      </Window>
    </section>
  )
}
