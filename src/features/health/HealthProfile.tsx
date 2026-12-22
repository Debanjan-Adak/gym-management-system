import { CaretDown, PencilSimple, Warning } from '@phosphor-icons/react'
import { useWide } from '@/lib/useWide'
import { useState } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { Sheet } from '@/components/shared/Sheet'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { TILE_LABEL } from '@/components/shared/StatTile'
import { HealthFields } from './HealthFields'
import { useHealthProfile, useSaveHealth } from './health-api'
import {
  bmiBand, DECLARATION, display, emptyValues, healthFlags, rowToValues, SECTIONS, signupQuestions, toPayload, validate,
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
        <span className="pb-1 text-right text-sm font-semibold">{band.label}<br /><span className="font-normal opacity-80">{Number(row.height_cm)} cm · {Number(row.weight_kg)} kg</span></span>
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

function EditSheet({ memberId, mode, row, sectionId, onClose }: { memberId: string; mode: Mode; row: HealthRow; sectionId: SectionId; onClose: () => void }) {
  const s = SECTIONS.find((x) => x.id === sectionId)!
  const [values, setValues] = useState<FormValues>(() => rowToValues(row, s.questions))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const save = useSaveHealth(memberId, mode.self)
  const submit = () => {
    const e = validate(s.questions, values)
    setErrors(e)
    if (Object.keys(e).length) return
    save.mutate({ data: toPayload(s.questions, values) }, { onSuccess: onClose })
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={s.title}
      footer={
        <>
          {save.isError && <p role="alert" className="mr-auto self-center text-sm text-[var(--danger)]">Couldn’t save. Try again.</p>}
          <button type="button" onClick={submit} disabled={save.isPending} className={primaryBtn}>{save.isPending ? <><Spinner />Saving…</> : 'Save answers'}</button>
        </>
      }
    >
      <HealthFields idPrefix={`edit-${sectionId}`} questions={s.questions} values={values} errors={errors} onChange={(k, v) => { setValues((p) => ({ ...p, [k]: v })); setErrors((e) => clearError(e, k)) }} />
    </Sheet>
  )
}

/** First fill for a member who has no health profile yet (e.g. joined before the form existed): every sign-up question
 *  and the declaration, in one sheet. */
function FirstFillSheet({ memberId, onClose }: { memberId: string; onClose: () => void }) {
  const ids: SectionId[] = ['about', 'medical', 'lifestyle', 'goals', 'body']
  const all: Question[] = ids.flatMap(signupQuestions)
  const [values, setValues] = useState<FormValues>(() => emptyValues(all))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [consent, setConsent] = useState(false)
  const [consentErr, setConsentErr] = useState(false)
  const save = useSaveHealth(memberId, true)
  const submit = () => {
    const e = validate(all, values)
    setErrors(e)
    setConsentErr(!consent)
    if (Object.keys(e).length || !consent) {
      document.getElementById(`first-${Object.keys(e)[0]}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return
    }
    save.mutate({ data: toPayload(all, values), consent: true }, { onSuccess: onClose })
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title="Health profile"
      footer={
        <>
          {(save.isError || Object.keys(errors).length > 0) && (
            <p role="alert" className="mr-auto self-center text-sm text-[var(--danger)]">{save.isError ? 'Couldn’t save. Try again.' : 'Some answers are missing'}</p>
          )}
          <button type="button" onClick={submit} disabled={save.isPending} className={primaryBtn}>{save.isPending ? <><Spinner />Saving…</> : 'Save answers'}</button>
        </>
      }
    >
      <div className="flex flex-col gap-8">
        {ids.map((id) => (
          <section key={id} aria-label={SECTIONS.find((x) => x.id === id)!.title}>
            <h3 className="mb-4 text-lg font-extrabold">{SECTIONS.find((x) => x.id === id)!.title}</h3>
            <HealthFields idPrefix="first" questions={signupQuestions(id)} values={values} errors={errors} onChange={(k, v) => { setValues((p) => ({ ...p, [k]: v })); setErrors((e) => clearError(e, k)) }} />
          </section>
        ))}
        <Declaration checked={consent} onChange={setConsent} error={consentErr} />
      </div>
    </Sheet>
  )
}

export function Declaration({ checked, onChange, error }: { checked: boolean; onChange: (v: boolean) => void; error?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <label className="flex gap-3 rounded-[var(--radius-lg)] border p-4 text-base leading-6">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-invalid={error} className="mt-1 size-6 shrink-0 accent-[var(--accent)]" />
        <span>{DECLARATION}</span>
      </label>
      {error && <p role="alert" className="text-sm text-[var(--danger)]">Tick the declaration to continue</p>}
    </div>
  )
}

/**
 * The member's health profile as cards, one per section of the paper form, each with its own Edit sheet.
 * self: the member's own view (no fitness test editing). canEditTests: the owner or the assigned trainer.
 */
export function HealthProfile({ memberId, self, canEditTests }: { memberId: string } & Mode) {
  const q = useHealthProfile(memberId)
  const [editing, setEditing] = useState<SectionId | null>(null)
  const [firstFill, setFirstFill] = useState(false)
  const wide = useWide()
  // A phone starts with every section folded, each saying how much is filled; a PC shows them all.
  const [unfolded, setUnfolded] = useState<SectionId[]>([])
  const mode = { self, canEditTests }

  if (q.isPending) return <SkeletonCard className="h-64 rounded-[var(--radius-lg)]" />
  if (q.isError) return <p role="alert" className="rounded-[var(--radius-lg)] border p-4">Couldn’t load the health profile</p>

  const row = q.data
  if (!row) {
    return (
      <section className="rounded-[var(--radius-lg)] bg-tile-sand p-4 text-tile-sand-fg lg:p-6">
        <h2 className="text-2xl font-black">{self ? 'Fill in your health profile' : 'Health profile not filled'}</h2>
        <p className="mt-2 text-sm">
          {self ? 'Your medical history, lifestyle and goals help your trainer plan safe workouts. It takes about 3 minutes.' : 'The member fills this in from their profile.'}
        </p>
        {self && <button type="button" onClick={() => setFirstFill(true)} className={`mt-4 ${primaryBtn}`}>Fill in</button>}
        {firstFill && <FirstFillSheet memberId={memberId} onClose={() => setFirstFill(false)} />}
      </section>
    )
  }

  const flags = self ? [] : healthFlags(row)
  const shown = SECTIONS.filter((s) => !s.staffOnly || !self || s.questions.some((x) => display(x, row)))

  return (
    <div className="flex flex-col gap-4">
      {flags.length > 0 && (
        <section aria-label="Health notes" className="flex gap-3 rounded-[var(--radius-lg)] bg-[var(--occ-mid-bg)] p-4 text-[var(--occ-fg)]">
          <Warning size={22} weight="fill" aria-hidden="true" className="mt-1 shrink-0" />
          <div>
            <p className="font-extrabold">Check before training</p>
            <p className="mt-1 text-sm">{flags.join(' · ')}</p>
          </div>
        </section>
      )}

      <BmiTile row={row} />

      {/* Cards differ a lot in height: two flowing columns on PC, so short cards never leave holes. */}
      <div className="flex flex-col gap-4 lg:block lg:columns-2 lg:gap-4 lg:[&>*]:mb-4 lg:[&>*]:break-inside-avoid [&>*]:min-w-0">
        {shown.map((s) => {
          const canEdit = s.staffOnly ? canEditTests : true
          // Body and tests: list what was measured, not a page of blanks.
          const sparse = s.id === 'body' || s.id === 'tests'
          const items = s.questions.filter((x) => !x.showIf || x.showIf(rowToValues(row, s.questions)))
          const filled = items.filter((x) => display(x, row) != null)
          const list = sparse ? filled : items
          const missing = items.length - filled.length
          const open = wide || unfolded.includes(s.id)
          return (
            <section key={s.id} className="rounded-[var(--radius-lg)] border bg-card p-4" aria-labelledby={`hs-${s.id}`}>
              <div className="flex items-center justify-between gap-3">
                {wide ? <h2 id={`hs-${s.id}`} className="text-lg font-extrabold">{s.title}</h2> : (
                  <h2 id={`hs-${s.id}`} className="-my-2 min-w-0 flex-1">
                    <button type="button" aria-expanded={open} onClick={() => setUnfolded((u) => (open ? u.filter((x) => x !== s.id) : [...u, s.id]))} className="flex min-h-14 w-full items-center gap-3 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block text-lg font-extrabold leading-6">{s.title}</span>
                        <span className="kit-note block text-base leading-6">{filled.length === 0 ? 'Nothing yet' : missing === 0 ? 'Complete' : `${filled.length} of ${items.length} filled`}</span>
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
              {open && sparse && missing > 0 && (
                <p className="mt-2 text-sm text-[var(--text-faint)]">
                  {filled.length === 0 ? (s.id === 'tests' ? 'No tests recorded yet' : 'Nothing measured yet') : `${missing} more not added`}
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
