import { CaretDown, Medal } from '@phosphor-icons/react'
import gsap from 'gsap'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Field } from '@/components/shared/Field'
import { btn, segItem, segTrack } from '@/components/shared/styles'
import { useUnsaved, Window } from '@/components/shared/Window'
import { Spinner } from '@/components/ui/spinner'
import { buzz, calm, DUR, EASE_OUT } from '@/lib/motion'
import { toast } from '@/lib/toast'
import { usePresence } from '@/lib/usePresence'
import { todayIst } from '../owner/ist'
import { formatPr, UNIT_LABEL, useExercises, useMyPrs, usePrActions, type PrInput, type Suggestion, type Unit } from './pr-api'
import { EMPTY, readDraft, RecordFields, type Draft } from './record-fields'
import { newsOf, type News } from './record-news'

type Item = Suggestion & { key: string }
const UNITS = Object.keys(UNIT_LABEL) as Unit[]
const OWN = 'own'
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const itemOf = (s: Suggestion): Item => ({ ...s, key: s.exercise_id ?? s.name })
const typed = (d?: Draft) => !!d && Object.values(d).some(Boolean)

function Dirty({ on }: { on: boolean }) { useUnsaved(on); return null }

/** Log records on one page: open a muscle, type the numbers next to any of its exercises, save once. A new best gets a cheer.
 *  `only` leaves the list out and logs that exercise. */
export function AddRecords({ open, onClose, only }: { open: boolean; onClose: () => void; only?: Suggestion }) {
  // Kept while it slides out, then dropped, so the next one starts empty.
  const { mounted } = usePresence(open, '--dur-sheet-out')
  return mounted ? <Records open={open} onClose={onClose} only={only} /> : null
}

function Records({ open, onClose, only: asked }: { open: boolean; onClose: () => void; only?: Suggestion }) {
  const [only] = useState(asked)
  const { addMany } = usePrActions()
  const exercises = useExercises()
  const mine = useMyPrs()
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [own, setOwn] = useState<{ name: string; unit: Unit }>({ name: '', unit: 'WEIGHT_REPS' })
  const [date, setDate] = useState(todayIst)
  const [problems, setProblems] = useState<Record<string, string>>({})
  const [news, setNews] = useState<News[] | null>(null)

  const all = only ? [itemOf(only)] : (exercises.data ?? []).map((e) => itemOf({ name: e.name, muscle_group: e.muscle_group, unit: e.unit, exercise_id: e.id }))
  const groups = [...new Set(all.flatMap((e) => e.muscle_group ?? []))].sort().map((title) => ({ title, list: all.filter((e) => e.muscle_group === title) }))
  const others = all.filter((e) => !e.muscle_group)
  const ownItem: Item = { name: own.name.trim(), muscle_group: null, unit: own.unit, exercise_id: null, key: OWN }
  const ownOn = !!ownItem.name || typed(drafts[OWN])
  const filled = [...all.filter((e) => typed(drafts[e.key])), ...(ownOn ? [ownItem] : [])]

  const clear = (key: string) => { if (problems[key]) setProblems((p) => ({ ...p, [key]: '' })) }
  const save = () => {
    if (filled.length === 0) return setProblems(only ? { [all[0].key]: readDraft(only.unit, EMPTY, date) as string } : {})
    const read = filled.map((i) => ({ i, pr: i.name ? readDraft(i.unit, drafts[i.key] ?? EMPTY, date) : 'Name the exercise.' }))
    const missing = read.filter((r): r is { i: Item; pr: string } => typeof r.pr === 'string')
    setProblems(Object.fromEntries(missing.map((r) => [r.i.key, r.pr])))
    if (missing.length) {
      const row = document.getElementById(`rec-${missing[0].i.key}`)
      const fold = row?.closest('details')
      if (fold) fold.open = true
      return row?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' })
    }
    // A typed name that is on the list already is that exercise, not a second one.
    const list = (read as { i: Item; pr: PrInput }[]).map(({ i, pr }) => ({ i: i.key === OWN ? all.find((e) => same(e.name, i.name) && e.unit === i.unit) ?? i : i, pr }))
    // Compared with the bests from before the save.
    const good = list.flatMap(({ i, pr }) => newsOf(i.name, i.unit, pr, mine.data?.find((g) => g.exercise.id === i.exercise_id)) ?? [])
    addMany.mutate(list.map(({ i, pr }) => ({ exercise: i, pr })), {
      onSuccess: () => {
        if (good.length && mine.isSuccess) return setNews(good)
        toast({ tone: 'done', title: list.length === 1 ? 'Record saved' : `${list.length} records saved` })
        onClose()
      },
    })
  }

  if (news) return <Window open={open} onClose={onClose} title={news.length === 1 ? 'New record' : `${news.length} new records`} footer={<button type="button" onClick={onClose} className={btn('primary', 'cta', 'w-full')}>Done</button>}><Cheer news={news} /></Window>

  const fields = (e: Item) => (
    <>
      <RecordFields unit={e.unit} name={e.key} value={drafts[e.key] ?? EMPTY} onChange={(d) => { setDrafts((a) => ({ ...a, [e.key]: d })); clear(e.key) }} />
      {problems[e.key] && <p role="alert" className="text-base text-[var(--danger)]">{problems[e.key]}</p>}
    </>
  )
  const row = (e: Item) => {
    const best = mine.data?.find((g) => g.exercise.id === e.exercise_id)?.best
    return (
      <li key={e.key} id={`rec-${e.key}`} role="group" aria-label={e.name} className="flex flex-col gap-2">
        {(!only || best) && (
          <div className="flex items-baseline justify-between gap-4">
            {!only && <h3 className="min-w-0 break-words text-base font-bold">{e.name}</h3>}
            {best && <p className="kit-note shrink-0 text-base">Best {formatPr(e.unit, best)}</p>}
          </div>
        )}
        {fields(e)}
      </li>
    )
  }
  return (
    <Window open={open} size="page" onClose={onClose} title={only ? only.name : 'Add a record'}
      footer={<button type="submit" form="records" disabled={addMany.isPending || (!only && filled.length === 0)} className={btn('primary', 'cta', 'w-full')}>{addMany.isPending ? <><Spinner />Saving…</> : filled.length > 1 ? `Save ${filled.length} records` : 'Save record'}</button>}>
      <Dirty on={filled.length > 0} />
      <form id="records" noValidate onSubmit={(e) => { e.preventDefault(); if (!addMany.isPending) save() }} className="flex flex-col gap-4">
        {only ? <ul>{row(all[0])}</ul> : (
          <div className="flex flex-col gap-2">
            {exercises.isPending && <p role="status" className="flex items-center gap-2 text-base text-muted-foreground"><Spinner />Loading exercises…</p>}
            {exercises.isError && <div role="alert" className="flex flex-col items-start gap-2"><p className="text-base">Couldn’t load the exercises.</p><button type="button" onClick={() => exercises.refetch()} className={btn('secondary', 'lg')}>Try again</button></div>}
            {groups.map((g) => (
              <Fold key={g.title} title={g.title} count={g.list.filter((e) => typed(drafts[e.key])).length}>
                <ul className="flex flex-col gap-6">{g.list.map(row)}</ul>
              </Fold>
            ))}
            {exercises.isSuccess && (
              <Fold title="Your own" count={others.filter((e) => typed(drafts[e.key])).length + Number(ownOn)}>
                {others.length > 0 && <ul className="mb-6 flex flex-col gap-6">{others.map(row)}</ul>}
                <div id={`rec-${OWN}`} role="group" aria-label="New exercise" className="flex flex-col gap-4">
                  <Field label="New exercise" maxLength={60} autoComplete="off" value={own.name} onChange={(e) => { setOwn({ ...own, name: e.target.value }); clear(OWN) }} />
                  <div role="radiogroup" aria-label="Measured in" className={segTrack}>
                    {UNITS.map((u) => (
                      <button key={u} type="button" role="radio" aria-checked={own.unit === u} className={`${segItem(own.unit === u)} ${own.unit === u ? 'bg-accent' : ''}`}
                        onClick={() => { if (u === own.unit) return; setOwn({ ...own, unit: u }); setDrafts((a) => ({ ...a, [OWN]: EMPTY })) }}>{u === 'WEIGHT_REPS' ? 'Weight' : UNIT_LABEL[u]}</button>
                    ))}
                  </div>
                  {fields(ownItem)}
                </div>
              </Fold>
            )}
          </div>
        )}
        <Field label="Date" type="date" max={todayIst()} value={date} onChange={(e) => setDate(e.target.value)} />
        {addMany.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save. Try again.</p>}
      </form>
    </Window>
  )
}

/** One muscle. Closed it still says how many of its exercises have numbers, so nothing typed is out of sight. */
function Fold({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <details className="group kit-tone-ink kit-card rounded-[var(--radius-lg)]">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 rounded-[var(--radius-lg)] px-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 text-lg font-extrabold leading-6">{title}</span>
        {count > 0 && <span className="shrink-0 text-base font-bold text-accent">{count} filled in</span>}
        <CaretDown size={20} weight="bold" aria-hidden="true" className="shrink-0 transition-transform duration-[var(--dur-fast)] group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="px-4 pb-4 pt-2">{children}</div>
    </details>
  )
}

const DOTS = Array.from({ length: 16 }, (_, i) => i)
const COLOURS = ['var(--ref-orange)', 'var(--ref-yellow)', 'var(--ref-lilac)', 'var(--ref-blue)', 'var(--ref-pink)']

/** A new best. 0ms the medal lands, 120ms the round dots fly out from behind it and fade, 200ms the records follow one by one. */
export function Cheer({ news }: { news: News[] }) {
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    buzz([15, 60, 30])
    if (calm()) return
    const ctx = gsap.context(() => {
      gsap.from('[data-medal]', { scale: 0.6, opacity: 0, duration: 0.5, ease: 'back.out(1.7)', delay: DUR.sheet })
      gsap.fromTo('[data-dot]', { x: 0, y: 0, scale: 1, opacity: 1 }, {
        x: (i) => Math.cos((i / DOTS.length) * Math.PI * 2) * (i % 2 ? 128 : 88), y: (i) => Math.sin((i / DOTS.length) * Math.PI * 2) * (i % 2 ? 72 : 52),
        scale: 0.4, duration: 0.9, ease: EASE_OUT, delay: DUR.sheet + 0.12,
      })
      gsap.to('[data-dot]', { opacity: 0, duration: 0.4, delay: DUR.sheet + 0.7 })
      gsap.from('[data-line]', { y: 12, opacity: 0, duration: DUR.sheet, ease: EASE_OUT, stagger: 0.06, delay: DUR.sheet + 0.2 })
    }, root)
    return () => ctx.revert()
  }, [])
  return (
    <div ref={root} role="status" className="flex flex-col gap-4 overflow-hidden">
      <div className="relative mx-auto grid h-40 w-full place-items-center">
        {DOTS.map((i) => <span key={i} data-dot aria-hidden="true" className="absolute size-4 rounded-full opacity-0" style={{ background: COLOURS[i % COLOURS.length] }} />)}
        <Medal data-medal size={96} weight="fill" aria-hidden="true" className="relative text-accent" />
      </div>
      <ul className="flex flex-col gap-2">
        {news.map((n) => <CheerRow key={n.name} {...n} />)}
      </ul>
    </div>
  )
}

function CheerRow({ name, best, line }: News) {
  return (
    <li data-line className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4">
      <p className="break-words text-base font-bold">{name}</p>
      <p className="mt-2 text-3xl font-black leading-8">{best}</p>
      <p className="kit-note mt-2 text-base">{line}</p>
    </li>
  )
}
