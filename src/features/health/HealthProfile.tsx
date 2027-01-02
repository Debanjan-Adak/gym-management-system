import { CaretDown, CaretRight, PencilSimple, Warning } from '@phosphor-icons/react'
import { useWide } from '@/lib/useWide'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { primaryBtn } from '@/components/shared/Field'
import { Sheet } from '@/components/shared/Sheet'
import { useUnsaved, Window } from '@/components/shared/Window'
import { toast } from '@/lib/toast'
import { calm } from '@/lib/motion'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { TILE_LABEL } from '@/components/shared/StatTile'
import { BirthdayForm, BirthdayWindow, useMyDetails } from '../member/BirthdayForm'
import { useMyTarget } from '../nutrition/nutrition-api'
import { HealthFields } from './HealthFields'
import { useHealthProfile, useSaveHealth } from './health-api'
import { draftKey, draftStarted, nextHealthStep } from './health-next'
import {
  bmiBand, DECLARATION, display, emptyValues, GROUPS, groupQuestions, healthFlags, rowToValues, SECTIONS, toPayload, validate,
  type FormValues, type HealthRow, type Question, type SectionId,
} from './health-questions'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

type Mode = { self: boolean; canEditTests: boolean }

/** Drop a question's error once it is changed (a yes/no tap clears its question's error). */
const clearError = (e: Record<string, string>, key: string) => {
  const k = key.replace(/__yn$/, '')
  if (!e[k]) return e
  const { [k]: _, ...rest } = e
  return rest
}

const BMI_TONE = { good: 'bg-[var(--occ-low-bg)]', warn: 'bg-[var(--occ-mid-bg)]', bad: 'bg-[var(--occ-full-bg)]' } as const

/** BMI as a figure with a marker on a 15 to 35 scale, coloured by WHO band. */
function BmiTile({ row }: { row: HealthRow }) {
  if (row.bmi == null) return null
  const bmi = Number(row.bmi)
  const band = bmiBand(bmi)
  const pos = Math.min(100, Math.max(0, ((bmi - 15) / 20) * 100))
  return (
    <section className={`rounded-[var(--radius-lg)] p-4 text-[var(--occ-fg)] lg:p-4 ${BMI_TONE[band.tone]}`} aria-label={`BMI ${bmi}, ${band.label}`}>
      <p className={TILE_LABEL}>BMI</p>
      <div className="mt-3 flex items-end justify-between gap-3">
        <span className="dot-num text-[3.5rem] leading-none lg:text-[4.5rem]">{bmi}</span>
        <span className="pb-1 text-right text-base font-semibold">{band.label}<br /><span className="font-normal opacity-80">{Number(row.height_cm)} cm · {Number(row.weight_kg)} kg</span></span>
      </div>
      {/* Bands 18.5 / 25 / 30 on the 15 to 35 scale; the dot is this member. */}
      <div aria-hidden="true" className="relative mt-4 flex h-2 overflow-visible rounded-full">
        <span className="h-full rounded-l-full bg-current opacity-25" style={{ width: '17.5%' }} />
        <span className="h-full bg-current opacity-60" style={{ width: '32.5%' }} />
        <span className="h-full bg-current opacity-40" style={{ width: '25%' }} />
        <span className="h-full rounded-r-full bg-current opacity-25" style={{ width: '25%' }} />
        <span className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-current bg-background" style={{ left: `${pos}%` }} />
      </div>
    </section>
  )
}

/** Answers changed but not saved: the window asks before it drops them. */
function Dirty({ on }: { on: boolean }) { useUnsaved(on); return null }

function EditSheet({ memberId, mode, row, sectionId, onClose }: { memberId: string; mode: Mode; row: HealthRow; sectionId: SectionId; onClose: () => void }) {
  const s = SECTIONS.find((x) => x.id === sectionId)!
  const groups = GROUPS.filter((g) => g.section === sectionId)
  const [values, setValues] = useState<FormValues>(() => rowToValues(row, s.questions))
  const [first] = useState(() => JSON.stringify(values))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const save = useSaveHealth(memberId, mode.self)
  const submit = () => {
    const e = validate(s.questions, values)
    setErrors(e)
    const bad = Object.keys(e)[0]
    if (bad) return void requestAnimationFrame(() => (document.getElementById(`edit-${sectionId}-${bad}`) ?? document.getElementById(`edit-${sectionId}-${bad}-l`))?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }))
    save.mutate({ data: toPayload(s.questions, values) }, { onSuccess: () => { toast({ tone: 'done', title: 'Health form saved' }); onClose() } })
  }
  return (
    <Window
      open
      onClose={onClose}
      title={s.title}
      footer={
        <>
          {save.isError && <p role="alert" className="mr-auto self-center text-base text-[var(--danger)]">Couldn’t save. Try again.</p>}
          <button type="button" onClick={submit} disabled={save.isPending} className={primaryBtn}>{save.isPending ? <><Spinner />Saving…</> : 'Save answers'}</button>
        </>
      }
    >
      <Dirty on={JSON.stringify(values) !== first} />
      <div className="flex flex-col gap-4">
        {groups.map((g) => (
          <section key={g.title} aria-label={g.title} className={groups.length > 1 ? 'kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4' : ''}>
            {groups.length > 1 && g.title !== s.title && <h3 className="mb-4 text-lg font-extrabold">{g.title}</h3>}
            <HealthFields idPrefix={`edit-${sectionId}`} questions={groupQuestions(g)} values={values} errors={errors} onChange={(k, v) => { setValues((p) => ({ ...p, [k]: v })); setErrors((e) => clearError(e, k)) }} />
          </section>
        ))}
      </div>
    </Window>
  )
}

const STEPS = GROUPS.map((g) => ({ title: g.title, questions: groupQuestions(g).filter((q) => q.signup !== false) })).filter((x) => x.questions.length > 0 && x.title !== 'Fitness tests')
const ASKED: Question[] = STEPS.flatMap((x) => x.questions)
type Draft = { step: number; values: FormValues }
const readDraft = (memberId: string): Draft | null => {
  try { return JSON.parse(sessionStorage.getItem(draftKey(memberId)) ?? 'null') } catch { return null }
}

/** One bar in place of "step 1 of 8" (the owner's choice): empty at the first group, about 70% two groups later, then a little
 *  more with every group. Going back a group is the only thing that lowers it. */
function AlmostThere({ at }: { at: number }) {
  const [shown, setShown] = useState(0)
  const share = at < 2 ? at * 0.45 : 0.7 + 0.27 * ((at - 2) / Math.max(1, STEPS.length - 3))
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(share))
    return () => cancelAnimationFrame(id)
  }, [share])
  const text = at === STEPS.length - 1 ? 'Last one' : at >= 2 ? 'Almost there' : at ? 'Good start' : 'A few quick questions'
  return (
    <div className="flex flex-col gap-2">
      <p className="text-base font-bold">{text}</p>
      <div role="progressbar" aria-label="Health form" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-valuetext={text} className="h-2 overflow-hidden rounded-full bg-foreground/15">
        <div className="h-full origin-left rounded-full bg-accent transition-transform duration-500 ease-[var(--ease-out)] motion-reduce:transition-none" style={{ transform: `scaleX(${shown})` }} />
      </div>
    </div>
  )
}

/** First fill for a member who has no health profile yet (e.g. joined before the form existed): one short group of questions at a
 *  time under a progress bar, the declaration last. Closing keeps the answers until the browser tab closes. */
export function FirstFillSheet({ memberId, onClose }: { memberId: string; onClose: () => void }) {
  const [draft] = useState(() => readDraft(memberId))
  const [step, setStep] = useState(Math.min(draft?.step ?? 0, STEPS.length - 1))
  const [values, setValues] = useState<FormValues>(() => ({ ...emptyValues(ASKED), ...draft?.values }))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [consent, setConsent] = useState(false)
  const [consentErr, setConsentErr] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const save = useSaveHealth(memberId, true)
  const [saved, setSaved] = useState(false)
  const target = useMyTarget(memberId).data
  const birthdayNeeded = !!target?.missing.includes('date of birth')
  const navigate = useNavigate()
  const onNutrition = useLocation().pathname.startsWith('/member/nutrition')
  const last = step === STEPS.length - 1
  useEffect(() => {
    try { sessionStorage.setItem(draftKey(memberId), JSON.stringify({ step, values } satisfies Draft)) } catch { /* ignore */ }
  }, [memberId, step, values])
  const go = (n: number) => {
    setStep(n)
    requestAnimationFrame(() => { heading.current?.closest('.overflow-y-auto')?.scrollTo({ top: 0 }); heading.current?.focus({ preventScroll: true }) })
  }
  const next = () => {
    const e = validate(STEPS[step].questions, values)
    setErrors(e)
    if (last) setConsentErr(!consent)
    const first = Object.keys(e)[0]
    if (first) return void requestAnimationFrame(() => (document.getElementById(`first-${first}`) ?? document.getElementById(`first-${first}-l`))?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
    if (!last) return go(step + 1)
    // Not mutate()'s callback: that is dropped if what opened the form leaves the page once the answers are in.
    if (consent) save.mutateAsync({ data: toPayload(ASKED, values), consent: true }).then(() => { sessionStorage.removeItem(draftKey(memberId)); setSaved(true) }, () => {})
  }
  if (saved) {
    const ready = !!target?.target
    return (
      <Sheet
        open
        onClose={onClose}
        title="Health form"
        footer={birthdayNeeded ? undefined : (
          <div className="flex w-full gap-2">
            <button type="button" onClick={onClose} className={btn(ready && !onNutrition ? 'secondary' : 'primary', 'lg', ready && !onNutrition ? '' : 'flex-1')}>Close</button>
            {ready && !onNutrition && <button type="button" onClick={() => { navigate('/member/nutrition'); onClose() }} className={btn('primary', 'lg', 'flex-1')}>See calorie goal</button>}
          </div>
        )}
      >
        <div className="flex flex-col gap-4">
          <div role="status" className="flex flex-col gap-1">
            <h3 className="text-2xl font-black">Saved</h3>
            {(birthdayNeeded || ready) && <p className="text-base leading-6">{birthdayNeeded ? 'Add your birthday to get your calorie goal.' : 'Your calorie goal is ready.'}</p>}
          </div>
          {birthdayNeeded && <BirthdayForm userId={memberId} onDone={() => {}} onCancel={onClose} cancel="Not now" />}
        </div>
      </Sheet>
    )
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title="Health form"
      footer={
        <div className="flex w-full flex-col gap-2">
          {save.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save. Try again.</p>}
          <div className="flex gap-2">
            {step > 0 && <button type="button" onClick={() => go(step - 1)} className={btn('secondary', 'lg')}>Back</button>}
            <button type="button" onClick={next} disabled={save.isPending} className={btn('primary', 'lg', 'flex-1')}>{save.isPending ? <><Spinner />Saving…</> : last ? 'Save answers' : 'Next'}</button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <AlmostThere at={step} />
        {step === 0 && (
          <div className="flex flex-col gap-1 text-base leading-6">
            <p>Your trainer uses it to plan safely, and it helps set your calorie goal.</p>
            <p className="kit-note">About 3 minutes. Only you, your trainer and the gym owner can read it.</p>
          </div>
        )}
        <h3 ref={heading} tabIndex={-1} className="text-2xl font-black outline-none">{STEPS[step].title}</h3>
        <HealthFields key={step} idPrefix="first" questions={STEPS[step].questions} values={values} errors={errors} onChange={(k, v) => { setValues((p) => ({ ...p, [k]: v })); setErrors((e) => clearError(e, k)) }} />
        {last && <Declaration checked={consent} onChange={(v) => { setConsent(v); setConsentErr(false) }} error={consentErr} />}
      </div>
    </Sheet>
  )
}

/** The member's own health form, opened where they are: the first fill, or the one section asked for. */
export function HealthWindow({ memberId, section, onClose }: { memberId: string; section: SectionId; onClose: () => void }) {
  const q = useHealthProfile(memberId)
  if (q.isPending) return null
  if (q.isLoadingError) return <Sheet open onClose={onClose} title="Health form"><p role="alert" className="text-base">Couldn’t load. Try again.</p></Sheet>
  return <Answer memberId={memberId} section={section} row={q.data} onClose={onClose} />
}

function Answer({ memberId, section, row, onClose }: { memberId: string; section: SectionId; row: HealthRow | null; onClose: () => void }) {
  // Which of the two is decided on opening: the first save makes a row while its window is still up.
  const [filled] = useState(!!row)
  return filled && row ? <EditSheet memberId={memberId} mode={{ self: true, canEditTests: false }} row={row} sectionId={section} onClose={onClose} />
    : <FirstFillSheet memberId={memberId} onClose={onClose} />
}

export function Declaration({ checked, onChange, error }: { checked: boolean; onChange: (v: boolean) => void; error?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <label className="flex gap-3 rounded-[var(--radius-lg)] border p-4 text-base leading-6">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-invalid={error} aria-describedby={error ? 'declaration-err' : undefined} className="mt-1 size-6 shrink-0 accent-[var(--accent)]" />
        <span>{DECLARATION}</span>
      </label>
      {error && <p id="declaration-err" role="alert" className="text-base text-[var(--danger)]">Tick the declaration to continue</p>}
    </div>
  )
}

/** What to know before this person trains, from their answers. Staff only. */
export function HealthNotes({ row }: { row: HealthRow }) {
  const flags = healthFlags(row)
  if (flags.length === 0) return null
  return (
    <section aria-label="Health notes" className="flex gap-3 rounded-[var(--radius-lg)] bg-[var(--occ-mid-bg)] p-4 text-[var(--occ-fg)]">
      <Warning size={22} weight="fill" aria-hidden="true" className="mt-1 shrink-0" />
      <div>
        <p className="font-extrabold">Check before training</p>
        <p className="mt-1 text-base">{flags.join(' · ')}</p>
      </div>
    </section>
  )
}

/**
 * The member's health form as cards, one per section of the paper form, each with its own Edit sheet.
 * brief: only what was answered, with a count of the rest.
 * self: the member's own view (no fitness test editing). canEditTests: the owner or the assigned trainer.
 */
export function HealthProfile(props: { memberId: string; brief?: boolean } & Mode) {
  const [firstFill, setFirstFill] = useState(false)
  // Kept beside the cards: the first save swaps them, and the window has to stay to say what is ready.
  return (
    <>
      <Answers {...props} onFill={() => setFirstFill(true)} />
      {firstFill && <FirstFillSheet memberId={props.memberId} onClose={() => setFirstFill(false)} />}
    </>
  )
}

/** "Next: ..." at the top of the member's own form, while something that matters is missing. */
function NextStep({ memberId, row, onSection }: { memberId: string; row: HealthRow; onSection: (id: SectionId) => void }) {
  const mine = useMyDetails(memberId).data
  const [birthday, setBirthday] = useState(false)
  const next = mine ? nextHealthStep(row, mine.date_of_birth) : null
  const section = SECTIONS.find((s) => s.id === next)
  return (
    <>
      {next && (
        <button type="button" aria-haspopup="dialog" onClick={() => (section ? onSection(section.id) : setBirthday(true))} className="flex min-h-14 w-full items-center gap-3 rounded-[var(--radius-lg)] border bg-card p-4 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-extrabold leading-6">Next: {!section ? 'add your birthday' : section.id === 'body' ? 'add your height and weight' : `finish ${section.title.toLowerCase()}`}</span>
            {(!section || section.id === 'body') && <span className="kit-note block text-base leading-6">Your calorie goal needs it.</span>}
          </span>
          <CaretRight size={20} weight="bold" aria-hidden="true" className="shrink-0 text-muted-foreground" />
        </button>
      )}
      {birthday && <BirthdayWindow userId={memberId} onClose={() => setBirthday(false)} />}
    </>
  )
}

function Answers({ memberId, self, canEditTests, brief, onFill }: { memberId: string; brief?: boolean; onFill: () => void } & Mode) {
  const q = useHealthProfile(memberId)
  const [editing, setEditing] = useState<SectionId | null>(null)
  const wide = useWide()
  // A phone starts with every section folded, each saying how much is filled; a PC shows them all.
  const [unfolded, setUnfolded] = useState<SectionId[]>([])
  const mode = { self, canEditTests }

  if (q.isPending) return <SkeletonCard className="h-64 rounded-[var(--radius-lg)]" />
  if (q.isLoadingError) return <p role="alert" className="rounded-[var(--radius-lg)] border p-4">Couldn’t load the health form</p>

  const row = q.data
  if (!row) {
    return (
      <section className="rounded-[var(--radius-lg)] bg-tile-sand p-4 text-tile-sand-fg lg:p-6">
        <h2 className="text-2xl font-black">{self ? 'Fill in your health form' : 'Health form not filled'}</h2>
        <p className="mt-2 text-sm">
          {self ? 'Your trainer uses it to plan safely, and it helps set your calorie goal.' : 'The member fills this in from their profile.'}
        </p>
        {self && <button type="button" onClick={onFill} className={`mt-4 ${primaryBtn}`}>{draftStarted(memberId) ? 'Continue' : 'Fill in'}</button>}
      </section>
    )
  }

  const shown = SECTIONS.filter((s) => !s.staffOnly || !self || s.questions.some((x) => display(x, row)))

  return (
    <div className="flex flex-col gap-4">
      {!self && <HealthNotes row={row} />}
      {self && <NextStep memberId={memberId} row={row} onSection={setEditing} />}

      <BmiTile row={row} />

      {/* Cards differ a lot in height: two flowing columns on PC, so short cards never leave holes. */}
      <div className="flex flex-col gap-4 lg:block lg:columns-2 lg:gap-4 lg:[&>*]:mb-4 lg:[&>*]:break-inside-avoid [&>*]:min-w-0">
        {shown.map((s) => {
          const canEdit = s.staffOnly ? canEditTests : true
          // Body and tests: list what was measured, not a page of blanks.
          const sparse = brief || s.id === 'body' || s.id === 'tests'
          const items = s.questions.filter((x) => !x.showIf || x.showIf(rowToValues(row, s.questions)))
          const filled = items.filter((x) => display(x, row) != null)
          const list = sparse ? filled : items
          const missing = items.length - filled.length
          const open = wide || unfolded.includes(s.id)
          // The member is not counted down for what they may leave empty.
          const needed = self && items.filter((x) => x.required && display(x, row) == null).length
          const state = filled.length === 0 && !self ? 'Nothing yet' : missing === 0 ? 'Complete'
            : !self ? `${filled.length} of ${items.length} filled` : needed ? `${needed} to add` : 'Nothing needed'
          return (
            <section key={s.id} className="rounded-[var(--radius-lg)] border bg-card p-4" aria-labelledby={`hs-${s.id}`}>
              <div className="flex items-center justify-between gap-3">
                {wide ? <h2 id={`hs-${s.id}`} className="text-lg font-extrabold">{s.title}</h2> : (
                  <h2 id={`hs-${s.id}`} className="-my-2 min-w-0 flex-1">
                    <button type="button" aria-expanded={open} onClick={() => setUnfolded((u) => (open ? u.filter((x) => x !== s.id) : [...u, s.id]))} className="flex min-h-14 w-full items-center gap-3 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block text-lg font-extrabold leading-6">{s.title}</span>
                        <span className="kit-note block text-base leading-6">{state}</span>
                      </span>
                      <CaretDown size={20} weight="bold" aria-hidden="true" className={`shrink-0 text-muted-foreground transition-transform duration-[var(--dur-fast)] ${open ? 'rotate-180' : ''}`} />
                    </button>
                  </h2>
                )}
                {canEdit && open && (
                  <button type="button" onClick={() => setEditing(s.id)} className={btn('quiet', 'sm', '-mr-2')}>
                    <PencilSimple size={18} aria-hidden="true" /> Edit
                  </button>
                )}
              </div>
              {open && list.length > 0 && (
                <dl className="mt-2 divide-y">
                  {list.map((x) => {
                    const v = display(x, row)
                    return (
                      <div key={x.key} className="flex flex-col gap-1 py-2 sm:flex-row sm:justify-between sm:gap-4">
                        <dt className="text-base text-muted-foreground">{x.label.replace(/ \(optional\)$/, '')}</dt>
                        <dd className={`text-base sm:text-right ${v ? 'font-semibold' : 'text-[var(--text-faint)]'}`}>{v ?? 'Not added'}</dd>
                      </div>
                    )
                  })}
                </dl>
              )}
              {open && sparse && missing > 0 && (!self || s.id === 'body') && (
                <p className="mt-2 text-sm text-[var(--text-faint)]">
                  {self ? 'The gym can measure the rest' : filled.length === 0 ? (s.id === 'tests' ? 'No tests recorded yet' : s.id === 'body' ? 'Nothing measured yet' : 'Nothing answered yet') : `${missing} more not added`}
                </p>
              )}
            </section>
          )
        })}
      </div>


      {editing && <EditSheet memberId={memberId} mode={mode} row={row} sectionId={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
