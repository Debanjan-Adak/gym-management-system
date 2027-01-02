import { useState } from 'react'
import { CaretDown, Plus, WhatsappLogo } from '@phosphor-icons/react'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { RoundButton } from '@/components/kit/RoundButton'
import { CheckField, Field, primaryBtn } from '@/components/shared/Field'
import { Block } from '@/components/shared/Skeleton'
import { Spinner } from '@/components/ui/spinner'
import { DateRangeInput } from '@/components/shared/DateInput'
import { DateNav } from '@/components/shared/DateNav'
import { Sheet } from '@/components/shared/Sheet'
import { useUnsaved, Window } from '@/components/shared/Window'
import { openWhatsApp, waShare } from '@/lib/contact'
import { shortDate } from '@/lib/short'
import { toast } from '@/lib/toast'
import { actionError } from '../staff/staff-api'
import { useClosureActions, useClosures } from './closures-api'
import { isoWeekday, useClosedWeekdays, useGymProfile } from '@/features/public/api'
import { useSavePublicProfile } from './api'
import { closureText } from './closure-text'
import { addDays, DAY_NAMES, todayIst } from './ist'
import { btn } from '@/components/shared/styles'

const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`
const utc = (d: string) => new Date(`${d}T00:00:00Z`)

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** The days the gym is closed every week. Staff are never due on them, and they never break a member's streak. */
function WeeklyClosed() {
  const profile = useGymProfile()
  const current = useClosedWeekdays()
  const save = useSavePublicProfile()
  const toggle = (w: number) => {
    const next = new Set(current)
    if (next.has(w)) next.delete(w)
    else next.add(w)
    save.mutate({ closed_weekdays: [...next].sort() }, { onSuccess: () => toast({ tone: 'done', title: 'Weekly closed days saved' }) })
  }
  const summary = profile.isLoadingError ? 'Not available' : profile.isPending ? <Block className="mt-1 h-4 w-32 rounded-md" /> : WEEK.filter((_, i) => current.has(i + 1)).join(', ') || 'None'
  return (
    <details className="kit-tone-ink kit-card group mt-6 rounded-[var(--radius-lg)]">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-[var(--radius-lg)] p-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-base font-bold">Closed every week</span>
          <span className="block text-base text-muted-foreground">{summary}</span>
        </span>
        <CaretDown size={20} weight="bold" aria-hidden="true" className="shrink-0 transition-transform duration-[var(--dur-fast)] group-open:rotate-180" />
      </summary>
      <div className="flex flex-wrap gap-2 px-4 pb-4">
        {WEEK.map((name, i) => (
          <button
            key={name}
            type="button"
            aria-pressed={current.has(i + 1)}
            disabled={save.isPending}
            onClick={() => toggle(i + 1)}
            className={btn('secondary', 'sm', 'aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background')}
          >
            {name}
          </button>
        ))}
      </div>
      {save.isError && <p role="alert" className="px-4 pb-4 text-base text-[var(--danger)]">Couldn’t save. Try again.</p>}
    </details>
  )
}

/** "24 Dec", or "3 days". */
const spanText = (days: string[]) => days.length === 1 ? shortDate(days[0]) : `${days.length} days`

/** The page's main action: first and last day, a reason, done. */
function AddHoliday({ onDone }: { onDone: (from: string) => void }) {
  const [range, setRange] = useState({ from: todayIst(), to: todayIst() })
  const [reason, setReason] = useState('')
  const { mark } = useClosureActions()
  useUnsaved(!!reason.trim() || range.from !== todayIst() || range.to !== todayIst())
  const dates: string[] = []
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) dates.push(d)
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        mark.mutate({ dates, reason, keep: !reason.trim() }, { onSuccess: () => { toast({ tone: 'done', title: `Gym closed: ${spanText(dates)}` }); onDone(range.from) } })
      }}
    >
      <div className="odl-field">
        <span className="odl-name">First and last day</span>
        <DateRangeInput label="First and last day" className="odl-input" from={range.from} to={range.to} onChange={setRange} />
      </div>
      <Field label="Reason (optional)" name="holiday-reason" placeholder="For example Diwali" maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} />
      <button type="submit" disabled={mark.isPending || dates.length === 0} className={primaryBtn}>
        {mark.isPending ? <><Spinner />Saving…</> : dates.length > 1 ? `Close for ${dates.length} days` : 'Close for the day'}
      </button>
      {mark.error && <p role="alert" className="text-base text-[var(--danger)]">{actionError(mark.error, "Couldn't save. Try again.")}</p>}
    </form>
  )
}

/** Holidays and closed days. Add holiday is the main way in. The month is the page: big days that show whether the gym is open, and why not.
 *  Tap a day to open it; tick "Select several days" to tap a few (a festival over three days), then the button under the
 *  month closes them together. Nothing changes until Mark closed or Open again. */
export default function ClosuresPage() {
  const today = todayIst()
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }))
  const [several, setSeveral] = useState(false)
  const [chosen, setChosen] = useState<string[]>([])
  const [reason, setReason] = useState('')
  // The window over the page. One tap opens it for a single day; several days are all picked first.
  const [asking, setAsking] = useState(false)
  const [adding, setAdding] = useState(false)

  const days = new Date(Date.UTC(ym.y, ym.m + 1, 0)).getUTCDate()
  const lead = (new Date(Date.UTC(ym.y, ym.m, 1)).getUTCDay() + 6) % 7
  const closures = useClosures(iso(ym.y, ym.m, 1), iso(ym.y, ym.m, days))
  const { mark, unmark } = useClosureActions()
  const closed = closures.data ?? new Map<string, string | null>()
  // A holiday can run over the end of a month: the shared message reads the weeks either side too.
  const around = useClosures(addDays(iso(ym.y, ym.m, 1), -31), addDays(iso(ym.y, ym.m, days), 31)).data
  const gym = useGymProfile().data?.gym_name ?? 'The gym'
  const err = mark.error ?? unmark.error
  const weeklyClosed = useClosedWeekdays()

  const sorted = [...chosen].sort()
  const closedIn = sorted.filter((d) => closed.has(d))
  const clear = () => { setAsking(false); setChosen([]); setReason('') }
  const move = (n: number) => { clear(); setYm(({ y, m }) => ({ y: m + n < 0 ? y - 1 : m + n > 11 ? y + 1 : y, m: (m + n + 12) % 12 })) }
  const pick = (d: string) => {
    mark.reset(); unmark.reset()
    if (several) { setChosen((c) => (c.includes(d) ? c.filter((x) => x !== d) : [...c, d])); return }
    setChosen([d]); setReason(closed.get(d) ?? ''); setAsking(true)
  }
  const toggleSeveral = (on: boolean) => { setSeveral(on); clear() }
  const heading = sorted.length === 1 ? dayFmt.format(utc(sorted[0])) : `${sorted.length} days chosen`

  const month = monthFmt.format(new Date(Date.UTC(ym.y, ym.m, 1)))

  return (
    <>
      <PageHead title="Holidays" actions={[{ label: 'Add holiday', Icon: Plus, onClick: () => { clear(); setAdding(true) } }]} />
      <Window open={adding} onClose={() => setAdding(false)} title="Add holiday">
        <AddHoliday onDone={(d) => { setAdding(false); setYm({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) - 1 }) }} />
      </Window>

      {/* The month comes first; the closed days of that month sit beside it on PC and under it on a phone. */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-4">
        <section aria-labelledby="month-title" className="kit-tone-ink kit-card min-w-0 rounded-[var(--radius-lg)] p-2 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <h2 id="month-title" className="sr-only">{month}</h2>
            <DateNav
              unit="month"
              label={month}
              onPrev={() => move(-1)}
              onNext={() => move(1)}
              className="!ml-0"
              pick={{ value: iso(ym.y, ym.m, 1), onPick: (d) => { clear(); setYm({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) - 1 }) } }}
            />
            <div className="ml-auto"><CheckField label="Select several days" checked={several} onChange={(e) => toggleSeveral(e.target.checked)} /></div>
          </div>

          <div role="grid" aria-labelledby="month-title" className="grid grid-cols-7 gap-1 sm:gap-2">
            {DAY_NAMES.map((d) => <span key={d} role="columnheader" className="pb-1 text-center text-sm font-semibold text-muted-foreground">{d}</span>)}
            {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const d = iso(ym.y, ym.m, i + 1)
              const isClosed = closed.has(d)
              const why = closed.get(d)
              const weekly = weeklyClosed.has(isoWeekday(d))
              const on = chosen.includes(d)
              const past = d < today
              return (
                <button
                  key={d}
                  type="button"
                  role="gridcell"
                  onClick={() => pick(d)}
                  aria-selected={on}
                  aria-label={`${dayFmt.format(utc(d))}${isClosed ? `, closed${why ? `, ${why}` : ''}` : weekly ? ', closed every week' : ', open'}`}
                  // Round days. Closed is solid red, the weekly day off is a dashed ring, chosen has the accent ring.
                  className={`relative mx-auto grid aspect-square min-h-11 w-full min-w-0 max-w-20 place-items-center rounded-full transition-colors after:absolute after:-inset-0.5 after:content-[''] ${
                    isClosed ? 'bg-[var(--status-bad)] text-[var(--status-fg)]'
                    : weekly ? 'border-2 border-dashed border-foreground/40 bg-transparent text-muted-foreground'
                    : 'bg-secondary hover:bg-foreground/10'
                  } ${on ? 'ring-2 ring-accent ring-offset-2 ring-offset-[var(--tile-ink)]' : ''} ${past && !on ? 'opacity-55' : ''}`}
                >
                  <span className={`text-base font-bold tabular-nums leading-none sm:text-lg ${d === today ? 'grid size-8 place-items-center rounded-full bg-foreground text-background' : ''}`}>{i + 1}</span>
                </button>
              )
            })}
          </div>

          {several && (
            <button type="button" disabled={sorted.length === 0} onClick={() => setAsking(true)} className={btn('primary', 'lg', 'mt-4 w-full')}>
              {sorted.length === 0 ? 'Tap the days' : `Continue with ${sorted.length} ${sorted.length === 1 ? 'day' : 'days'}`}
            </button>
          )}

          <ul aria-label="Key" className="mt-4 flex flex-wrap gap-x-6 gap-y-2 px-2 text-base">
            <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-4 rounded-full bg-[var(--status-bad)]" />Closed</li>
            <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-4 rounded-full border-2 border-dashed border-foreground/40" />Closed every week</li>
          </ul>
          {closures.isLoadingError && <p role="alert" className="mt-3 px-2 text-base">Couldn&apos;t load closed days. <button onClick={() => closures.refetch()} className={btn('secondary', 'md')}>Try again</button></p>}
        </section>

        <RowGroup title={`Closed in ${month}`} count={closed.size} loading={closures.isPending} empty="No closed days">
          {[...closed.entries()].map(([d, r]) => (
            <Row
              key={d}
              title={`${utc(d).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })} ${shortDate(d)}`}
              line={r || 'No reason given'}
              menu={<RoundButton label={`Share ${shortDate(d)} on WhatsApp`} Icon={WhatsappLogo} weight="fill" onClick={() => openWhatsApp(waShare(closureText(d, around ?? closed, gym)))} />}
              onClick={() => { setSeveral(false); setChosen([d]); setReason(r ?? ''); setAsking(true) }}
            />
          ))}
        </RowGroup>
      </div>

      <WeeklyClosed />

      <Sheet open={asking && sorted.length > 0} onClose={several ? () => setAsking(false) : clear} title={heading}>
        <section aria-label="Chosen days" className="flex flex-col gap-4">
          <p className="text-base text-muted-foreground">
            {sorted.length > 1
              ? `${sorted.map((d) => Number(d.slice(8))).join(', ')} · ${closedIn.length ? `${closedIn.length} already closed` : 'all open now'}`
              : closed.has(sorted[0]) ? 'Closed on this day.' : 'Open on this day.'}
          </p>
          <Field label="Reason (optional)" name="closure-reason" placeholder="For example Diwali" maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="sheet-row flex flex-wrap items-center gap-3">
            <button type="button" disabled={mark.isPending} onClick={() => mark.mutate({ dates: sorted, reason }, { onSuccess: () => { toast({ tone: 'done', title: closedIn.length === sorted.length ? 'Reason saved' : `Gym closed: ${spanText(sorted)}` }); clear() } })} className={primaryBtn}>
              {mark.isPending ? <><Spinner />Saving…</> : closedIn.length === sorted.length ? 'Save reason' : sorted.length > 1 ? `Close ${sorted.length} days` : 'Mark closed'}
            </button>
            {closedIn.length > 0 && (
              <button type="button" disabled={unmark.isPending} onClick={() => unmark.mutate(closedIn, { onSuccess: () => { toast({ tone: 'done', title: `Gym open: ${spanText(closedIn)}` }); clear() } })} className={btn('secondary', 'lg')}>
                {closedIn.length > 1 ? `Open ${closedIn.length} days again` : 'Open again'}
              </button>
            )}
          </div>
          {err && <p role="alert" className="text-base text-[var(--danger)]">{actionError(err, "Couldn't save. Try again.")}</p>}
        </section>
      </Sheet>
    </>
  )
}
