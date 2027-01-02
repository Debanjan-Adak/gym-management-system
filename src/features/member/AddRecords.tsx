import { CaretDown, Medal, ShareNetwork } from '@phosphor-icons/react'
import gsap from 'gsap'
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Field } from '@/components/shared/Field'
import { SearchField, STICKY_SHEET } from '@/components/shared/SearchField'
import { btn, segItem, segTrack } from '@/components/shared/styles'
import { useUnsaved, Window } from '@/components/shared/Window'
import { Spinner } from '@/components/ui/spinner'
import { focusField, touchFirst } from '@/lib/focusField'
import { buzz, calm, DUR, EASE_OUT } from '@/lib/motion'
import { toast } from '@/lib/toast'
import { usePresence } from '@/lib/usePresence'
import { todayIst } from '../owner/ist'
import { formatPr, UNIT_LABEL, useExercises, useMyPrs, usePrActions, type PrInput, type Suggestion, type Unit } from './pr-api'
import { EMPTY, readDraft, RecordFields, type Draft } from './record-fields'
import { newsOf, type News } from './record-news'
import { JourneySheet } from '../journey/JourneySheet'
import { recordFigure } from '../journey/figures'
import { searchExercises } from './record-search'

type Item = Suggestion & { key: string }
const UNITS = Object.keys(UNIT_LABEL) as Unit[]
const OWN = 'own'
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const itemOf = (s: Suggestion): Item => ({ ...s, key: s.exercise_id ?? s.name })
const typed = (d?: Draft) => !!d && Object.values(d).some(Boolean)

function Dirty({ on }: { on: boolean }) { useUnsaved(on); return null }

/** Log records on one page: open any exercise under its muscle, type the numbers, save once. A new best gets a cheer.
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
  const [query, setQuery] = useState('')

  const all = only ? [itemOf(only)] : (exercises.data ?? []).map((e) => itemOf({ name: e.name, muscle_group: e.muscle_group, unit: e.unit, exercise_id: e.id }))
  const searching = query.trim() !== ''
  const shown = searchExercises(all, query)
  const groups = [...new Set(shown.flatMap((e) => e.muscle_group ?? []))].sort().map((title) => ({ title, list: shown.filter((e) => e.muscle_group === title) }))
  const others = shown.filter((e) => !e.muscle_group)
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
      // A row the search hides has to be back before it can be opened.
      if (searching && !document.getElementById(`rec-${missing[0].i.key}`)) flushSync(() => setQuery(''))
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
        if (good.length && mine.data) return setNews(good)
        toast({ tone: 'done', title: list.length === 1 ? 'Record saved' : `${list.length} records saved` })
        onClose()
      },
    })
  }

  if (news) return <Window open={open} onClose={onClose} title={news.length === 1 ? 'New record' : `${news.length} new records`} footer={<button type="button" onClick={onClose} className={btn('primary', 'cta', 'w-full')}>Done</button>}><Cheer news={news} /></Window>

  // The exercises recorded most recently, one tap away.
  const last = [...(mine.data ?? [])].filter((g) => g.prs.length > 0).sort((a, b) => b.prs[0].achieved_on.localeCompare(a.prs[0].achieved_on))
    .flatMap((g) => all.find((e) => e.exercise_id === g.exercise.id) ?? []).slice(0, 4)
  // The phone's Go or Next key moves along the row; only the Save button saves.
  const enter = (ev: KeyboardEvent<HTMLFormElement>) => {
    const at = ev.target
    if (ev.key !== 'Enter' || !(at instanceof HTMLInputElement)) return
    ev.preventDefault()
    if (at.type === 'search') return at.blur()
    const inputs = [...(at.closest('[role="group"]')?.querySelectorAll('input') ?? [])]
    if (inputs.length === 0) return
    const next = inputs[inputs.indexOf(at) + 1]
    if (next) next.focus()
    else at.blur()
  }

  const fields = (e: Item, name = e.key) => (
    <>
      <RecordFields stepping unit={e.unit} name={name} value={drafts[e.key] ?? EMPTY} onChange={(d) => { setDrafts((a) => ({ ...a, [e.key]: d })); clear(e.key) }} />
      {problems[e.key] && <p role="alert" className="text-base text-[var(--danger)]">{problems[e.key]}</p>}
    </>
  )
  const bestOf = (e: Item) => {
    const best = mine.data?.find((g) => g.exercise.id === e.exercise_id)?.best
    return best ? `Best ${formatPr(e.unit, best)}` : undefined
  }
  /** What a closed row says is typed in it, so nothing typed is out of sight. */
  const typedOf = (e: Item) => {
    const pr = readDraft(e.unit, drafts[e.key] ?? EMPTY, date)
    return typeof pr === 'string' ? 'Not finished' : formatPr(e.unit, pr)
  }
  /** What was searched for and is not on the list becomes a new exercise, ready for its numbers. */
  const addTyped = () => {
    flushSync(() => { setOwn((o) => ({ ...o, name: query.trim().slice(0, 60) })); setQuery('') })
    clear(OWN)
    const fold = document.getElementById(`rec-${OWN}`) as HTMLDetailsElement
    fold.open = true
    focusField(fold.querySelector<HTMLInputElement>('input[type="number"]'))
  }
  const row = (e: Item, prefix = 'rec') => (
    <Drop key={e.key} id={`${prefix}-${e.key}`} title={e.name} typed={typed(drafts[e.key]) ? typedOf(e) : undefined} best={bestOf(e)}>
      {fields(e, prefix === 'rec' ? e.key : `${prefix}-${e.key}`)}
    </Drop>
  )
  return (
    <Window open={open} size="page" onClose={onClose} title={only ? only.name : 'Add a record'}
      footer={(only || filled.length > 0) && <button type="submit" form="records" disabled={addMany.isPending} className={btn('primary', 'cta', 'w-full')}>{addMany.isPending ? <><Spinner />Saving…</> : filled.length > 1 ? `Save ${filled.length} records` : 'Save record'}</button>}>
      <Dirty on={filled.length > 0} />
      <form id="records" noValidate onKeyDown={enter} onSubmit={(e) => { e.preventDefault(); if (!addMany.isPending) save() }} className="flex flex-col gap-6">
        {only ? (
          <div id={`rec-${all[0].key}`} role="group" aria-label={all[0].name} className="flex flex-col gap-2">
            {bestOf(all[0]) && <p className="kit-note text-base">{bestOf(all[0])}</p>}
            {fields(all[0])}
          </div>
        ) : (
          <>
          {/* While numbers are typed on a phone the search makes way: with the keyboard up it would cover the labels. */}
          <div className={`${STICKY_SHEET} -my-2 max-lg:[#records:has(details_input:focus)_&]:static`}><SearchField value={query} onChange={(q) => { setQuery(q); document.getElementById('records')?.scrollIntoView({ block: 'start' }) }} label="Search exercises" /></div>
          <div className="flex flex-col gap-6">
            {exercises.isPending && <p role="status" className="flex items-center gap-2 text-base text-muted-foreground"><Spinner />Loading exercises…</p>}
            {exercises.isLoadingError && <div role="alert" className="flex flex-col items-start gap-2"><p className="text-base">Couldn’t load the exercises.</p><button type="button" onClick={() => exercises.refetch()} className={btn('secondary', 'lg')}>Try again</button></div>}
            {!searching && last.length > 0 && <Section title="Your last ones">{last.map((e) => row(e, 'last'))}</Section>}
            {groups.map((g) => <Section key={g.title} title={g.title}>{g.list.map((e) => row(e))}</Section>)}
            {searching && exercises.data && shown.length === 0 && (
              <div role="status" className="flex flex-col items-start gap-2">
                <p className="text-base">Not in the list</p>
                <button type="button" onClick={addTyped} className={btn('secondary', 'lg', 'max-w-full break-all')}>Add “{query.trim()}”</button>
              </div>
            )}
            {exercises.data && (!searching || others.length > 0) && (
              <Section title="Your own">
                {others.map((e) => row(e))}
                {!searching && <Drop id={`rec-${OWN}`} title="New exercise" typed={ownOn ? typedOf(ownItem) : undefined}>
                  <Field label="Name" enterKeyHint="next" maxLength={60} autoComplete="off" value={own.name} onChange={(e) => { setOwn({ ...own, name: e.target.value }); clear(OWN) }} />
                  <div role="radiogroup" aria-label="Measured in" className={segTrack}>
                    {UNITS.map((u) => (
                      <button key={u} type="button" role="radio" aria-checked={own.unit === u} className={`${segItem(own.unit === u)} ${own.unit === u ? 'bg-accent' : ''}`}
                        onClick={() => { if (u === own.unit) return; setOwn({ ...own, unit: u }); setDrafts((a) => ({ ...a, [OWN]: EMPTY })) }}>{u === 'WEIGHT_REPS' ? 'Weight' : UNIT_LABEL[u]}</button>
                    ))}
                  </div>
                  {fields(ownItem)}
                </Drop>}
              </Section>
            )}
          </div>
          </>
        )}
        <Field label="Date" type="date" max={todayIst()} value={date} onChange={(e) => setDate(e.target.value)} />
        {addMany.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save. Try again.</p>}
      </form>
    </Window>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-lg font-extrabold leading-6">{title}</h3>
      {children}
    </section>
  )
}

/** One exercise, opened in place. */
function Drop({ id, title, typed, best, children }: { id: string; title: string; typed?: string; best?: string; children: ReactNode }) {
  return (
    <details id={id} role="group" aria-label={title} className="group kit-drop kit-tone-ink kit-card rounded-[var(--radius-lg)]">
      {/* Opened here and not by the browser, so with a mouse the field can take the cursor within the click. Code that opens a row for an error skips this. */}
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 rounded-[var(--radius-lg)] px-4 py-2 active:bg-[color-mix(in_srgb,var(--text)_8%,transparent)] [&::-webkit-details-marker]:hidden"
        onClick={(e) => {
          const row = e.currentTarget.parentElement as HTMLDetailsElement
          if (row.open) return
          e.preventDefault()
          row.open = true
          focusField(row.querySelector('input'))
          // No cursor on a phone, so nothing else brings fields that opened under the edge into view.
          if (touchFirst()) setTimeout(() => row.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }), 250)
        }}>
        <span className="min-w-0 flex-1 break-words">
          <span className="block text-base font-bold">{title}</span>
          {typed ? <span className="block text-base font-bold text-accent">{typed}</span> : best && <span className="kit-note block text-base">{best}</span>}
        </span>
        <CaretDown size={20} weight="bold" aria-hidden="true" className="shrink-0 transition-transform duration-[var(--dur-fast)] ease-[var(--ease-out)] group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="flex flex-col gap-4 px-4 pb-4 pt-2">{children}</div>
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
  const [sharing, setSharing] = useState(false)
  const record = recordFigure(name, best)
  return (
    <li data-line className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4">
      <p className="break-words text-base font-bold">{name}</p>
      <p className="mt-2 text-3xl font-black leading-8">{best}</p>
      <p className="kit-note mt-2 text-base">{line}</p>
      {record && (
        <>
          <button type="button" onClick={() => setSharing(true)} className={btn('secondary', 'md', 'mt-4')}><ShareNetwork weight="fill" aria-hidden="true" />Share</button>
          <JourneySheet open={sharing} onClose={() => setSharing(false)} moment={{ record }} />
        </>
      )}
    </li>
  )
}
