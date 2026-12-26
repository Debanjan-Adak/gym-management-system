import { Check, MagnifyingGlass, Medal, Plus, X } from '@phosphor-icons/react'
import gsap from 'gsap'
import { useLayoutEffect, useRef, useState } from 'react'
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

type Item = Suggestion & { key: string; draft: Draft }
const UNITS = Object.keys(UNIT_LABEL) as Unit[]
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

function Dirty({ on }: { on: boolean }) { useUnsaved(on); return null }

/** Log records: tick one or several exercises (or name your own), fill them on one page, save once. A new best gets a cheer.
 *  `only` skips the list and logs that exercise. */
export function AddRecords({ open, onClose, only }: { open: boolean; onClose: () => void; only?: Suggestion }) {
  // Kept while it slides out, then dropped, so the next one starts empty.
  const { mounted } = usePresence(open, '--dur-sheet-out')
  return mounted ? <Records open={open} onClose={onClose} only={only} /> : null
}

function Records({ open, onClose, only: asked }: { open: boolean; onClose: () => void; only?: Suggestion }) {
  const [only] = useState(asked)
  const item = (s: Suggestion): Item => ({ ...s, key: s.exercise_id ?? s.name, draft: EMPTY })
  const { addMany } = usePrActions()
  const mine = useMyPrs()
  const [items, setItems] = useState<Item[]>(() => (only ? [item(only)] : []))
  const [filling, setFilling] = useState(!!only)
  const [date, setDate] = useState(todayIst)
  const [problems, setProblems] = useState<Record<string, string>>({})
  const [news, setNews] = useState<News[] | null>(null)
  const typed = items.some((i) => Object.values(i.draft).some(Boolean))

  const toggle = (s: Suggestion) => setItems((a) => (a.some((i) => same(i.name, s.name)) ? a.filter((i) => !same(i.name, s.name)) : [...a, item(s)]))
  const drop = (key: string) => {
    const left = items.filter((i) => i.key !== key)
    setItems(left)
    if (left.length === 0) setFilling(false)
  }
  const save = () => {
    const read = items.map((i) => ({ i, pr: readDraft(i.unit, i.draft, date) }))
    const missing = read.filter((r): r is { i: Item; pr: string } => typeof r.pr === 'string')
    setProblems(Object.fromEntries(missing.map((r) => [r.i.key, r.pr])))
    if (missing.length) return document.getElementById(`rec-${missing[0].i.key}`)?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' })
    const list = read as { i: Item; pr: PrInput }[]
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
  return (
    <Window open={open} size="page" onClose={onClose} onBack={filling && !only ? () => setFilling(false) : undefined}
      title={only ? only.name : filling ? 'Your numbers' : 'Add a record'}
      footer={filling
        ? <button type="submit" form="records" disabled={addMany.isPending} className={btn('primary', 'cta', 'w-full')}>{addMany.isPending ? <><Spinner />Saving…</> : items.length === 1 ? 'Save record' : `Save ${items.length} records`}</button>
        : <button type="button" disabled={items.length === 0} onClick={() => setFilling(true)} className={btn('primary', 'cta', 'w-full')}>{items.length === 0 ? 'Pick exercises' : `Continue with ${items.length}`}</button>}>
      <Dirty on={typed} />
      {filling ? (
        <form id="records" noValidate onSubmit={(e) => { e.preventDefault(); if (!addMany.isPending) save() }} className="flex flex-col gap-4">
          {items.map((i) => {
            const best = mine.data?.find((g) => g.exercise.id === i.exercise_id)?.best
            return (
              <section key={i.key} id={`rec-${i.key}`} aria-label={i.name} className="kit-tone-ink kit-card flex flex-col gap-4 rounded-[var(--radius-lg)] p-4">
                {(!only || best) && (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      {!only && <h3 className="break-words text-lg font-extrabold leading-6">{i.name}</h3>}
                      {best && <p className="kit-note text-base">Best {formatPr(i.unit, best)}</p>}
                    </div>
                    {!only && <button type="button" aria-label={`Remove ${i.name}`} onClick={() => drop(i.key)} className={btn('quiet', 'icon')}><X size={20} weight="bold" aria-hidden="true" /></button>}
                  </div>
                )}
                <RecordFields unit={i.unit} name={i.key} value={i.draft} onChange={(draft) => {
                  setItems((a) => a.map((x) => (x.key === i.key ? { ...x, draft } : x)))
                  if (problems[i.key]) setProblems((p) => ({ ...p, [i.key]: '' }))
                }} />
                {problems[i.key] && <p role="alert" className="text-base text-[var(--danger)]">{problems[i.key]}</p>}
              </section>
            )
          })}
          <Field label="Date" type="date" max={todayIst()} value={date} onChange={(e) => setDate(e.target.value)} />
          {addMany.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save. Try again.</p>}
        </form>
      ) : <Pick items={items} onToggle={toggle} />}
    </Window>
  )
}

/** The ready list by muscle, the ones this member logs first. Typing narrows it, and a name that is not there can be added. */
function Pick({ items, onToggle }: { items: Item[]; onToggle: (s: Suggestion) => void }) {
  const exercises = useExercises()
  const mine = useMyPrs()
  const [text, setText] = useState('')
  const [unit, setUnit] = useState<Unit>('WEIGHT_REPS')
  const q = text.trim()
  const all: Suggestion[] = (exercises.data ?? []).map((e) => ({ name: e.name, muscle_group: e.muscle_group, unit: e.unit, exercise_id: e.id }))
  const own = items.filter((i) => !i.exercise_id)
  const words = q.toLowerCase().split(/\s+/)
  const found = [...own, ...all].filter((e) => words.every((w) => `${e.name} ${e.muscle_group ?? ''}`.toLowerCase().includes(w)))
  const recent = q ? [] : (mine.data ?? []).filter((g) => g.prs.length).sort((a, b) => b.prs[0].achieved_on.localeCompare(a.prs[0].achieved_on)).slice(0, 4).map((g) => g.exercise.id)
  const groups = [
    { title: 'Your last ones', list: recent.flatMap((id) => all.find((e) => e.exercise_id === id) ?? []) },
    ...[...new Set(found.map((e) => e.muscle_group ?? 'Other'))].sort((a, b) => Number(a === 'Other') - Number(b === 'Other') || a.localeCompare(b))
      .map((title) => ({ title, list: found.filter((e) => (e.muscle_group ?? 'Other') === title && !recent.includes(e.exercise_id ?? '')) })),
  ].filter((g) => g.list.length)
  const known = [...own, ...all].some((e) => same(e.name, q))

  return (
    <div className="flex flex-col gap-4">
      {/* Stays on top while the list scrolls under it. */}
      <div className="sticky -top-4 z-10 -mx-4 -mt-4 bg-background p-4">
        <label className="relative block">
          <MagnifyingGlass size={20} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={60} autoComplete="off" enterKeyHint="done" aria-label="Find an exercise" placeholder="Find or name an exercise"
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
            className="h-12 w-full rounded-full border border-[var(--border-strong)] bg-[var(--tile-ink)] pl-12 pr-12 text-base text-foreground placeholder:text-muted-foreground focus:border-foreground" />
          {text && <button type="button" aria-label="Clear" onClick={() => setText('')} className="absolute right-0 top-0 grid size-12 place-items-center rounded-full"><X size={20} weight="bold" aria-hidden="true" /></button>}
        </label>
      </div>
      {exercises.isPending && <p role="status" className="flex items-center gap-2 text-base text-muted-foreground"><Spinner />Loading exercises…</p>}
      {exercises.isError && <div role="alert" className="flex flex-col items-start gap-2"><p className="text-base">Couldn’t load the exercises.</p><button type="button" onClick={() => exercises.refetch()} className={btn('secondary', 'lg')}>Try again</button></div>}
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title}>
          <h3 className="text-lg font-extrabold leading-6">{g.title}</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {g.list.map((e) => {
              const on = items.some((i) => same(i.name, e.name))
              return (
                <li key={e.exercise_id ?? e.name} className="max-w-full">
                  <button type="button" aria-pressed={on} onClick={() => { buzz(5); onToggle(e) }}
                    className={`kit-press flex min-h-12 max-w-full items-center gap-2 rounded-full px-4 text-left text-base font-bold ${on ? 'bg-accent text-accent-foreground' : 'bg-[var(--tile-ink)] text-foreground'}`}>
                    <span className="min-w-0 truncate">{e.name}</span>
                    {on ? <Check size={20} weight="bold" aria-hidden="true" className="heart-pop shrink-0" /> : <Plus size={20} weight="bold" aria-hidden="true" className="shrink-0 text-muted-foreground" />}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {exercises.isSuccess && q.length >= 2 && !known && (
        <section aria-label="Your own exercise" className="kit-tone-ink kit-card flex flex-col gap-4 rounded-[var(--radius-lg)] p-4">
          <h3 className="break-words text-lg font-extrabold leading-6">Add “{q}” as your own</h3>
          <div role="radiogroup" aria-label="Measured in" className={segTrack}>
            {UNITS.map((u) => <button key={u} type="button" role="radio" aria-checked={unit === u} onClick={() => setUnit(u)} className={`${segItem(unit === u)} ${unit === u ? 'bg-accent' : ''}`}>{u === 'WEIGHT_REPS' ? 'Weight' : UNIT_LABEL[u]}</button>)}
          </div>
          <button type="button" onClick={() => { onToggle({ name: q, muscle_group: null, unit, exercise_id: null }); setText('') }} className={btn('secondary', 'lg')}><Plus size={20} weight="bold" aria-hidden="true" />Add it</button>
        </section>
      )}
    </div>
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
