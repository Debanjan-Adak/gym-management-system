import { useState } from 'react'
import { CaretDown, Check } from '@phosphor-icons/react'
import { CheckField, Field, primaryBtn } from '@/components/shared/Field'
import { Block } from '@/components/shared/Skeleton'
import { Spinner } from '@/components/ui/spinner'
import { CompactRow, ListCard } from '@/components/shared/ListCard'
import { DateNav } from '@/components/shared/DateNav'
import { PreviewLayout } from '@/components/shared/PreviewLayout'
import { Sheet } from '@/components/shared/Sheet'
import { shortDate } from '@/lib/short'
import { actionError } from '../staff/staff-api'
import { useClosureActions, useClosures } from './closures-api'
import { isoWeekday, useClosedWeekdays, useGymProfile } from '@/features/public/api'
import { useSavePublicProfile } from './api'
import { DAY_NAMES, todayIst } from './ist'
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
    save.mutate({ closed_weekdays: [...next].sort() })
  }
  const summary = profile.isError ? 'Not available' : profile.isPending ? <Block className="mt-1 h-4 w-32 rounded-md" /> : WEEK.filter((_, i) => current.has(i + 1)).join(', ') || 'None'
  return (
    <details className="group mt-6 rounded-[var(--radius-lg)] border bg-card">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-[var(--radius-lg)] p-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-lg font-extrabold">Closed every week</span>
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
      {save.isError && <p role="alert" className="px-4 pb-4 text-sm text-[var(--danger)]">Couldn’t save. Try again.</p>}
    </details>
  )
}

/** Holidays and closed days. The month is the page: big days that show whether the gym is open, and why not.
 *  Tap a day to choose it; tick "Select several days" to tap a few (a festival over three days) and close them
 *  together. Nothing changes until Mark closed or Open again. */
export default function ClosuresPage() {
  const today = todayIst()
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }))
  const [several, setSeveral] = useState(false)
  const [chosen, setChosen] = useState<string[]>([])
  const [reason, setReason] = useState('')

  const days = new Date(Date.UTC(ym.y, ym.m + 1, 0)).getUTCDate()
  const lead = (new Date(Date.UTC(ym.y, ym.m, 1)).getUTCDay() + 6) % 7
  const closures = useClosures(iso(ym.y, ym.m, 1), iso(ym.y, ym.m, days))
  const { mark, unmark } = useClosureActions()
  const closed = closures.data ?? new Map<string, string | null>()
  const err = mark.error ?? unmark.error
  const weeklyClosed = useClosedWeekdays()

  const sorted = [...chosen].sort()
  const closedIn = sorted.filter((d) => closed.has(d))
  const clear = () => { setChosen([]); setReason('') }
  const move = (n: number) => { clear(); setYm(({ y, m }) => ({ y: m + n < 0 ? y - 1 : m + n > 11 ? y + 1 : y, m: (m + n + 12) % 12 })) }
  const pick = (d: string) => {
    mark.reset(); unmark.reset()
    if (several) { setChosen((c) => (c.includes(d) ? c.filter((x) => x !== d) : [...c, d])); return }
    if (chosen.length === 1 && chosen[0] === d) return clear()
    setChosen([d]); setReason(closed.get(d) ?? '')
  }
  const toggleSeveral = (on: boolean) => { setSeveral(on); if (!on && chosen.length > 1) clear() }
  const heading = sorted.length === 1 ? dayFmt.format(utc(sorted[0])) : `${sorted.length} days chosen`

  const closedList = (
          <ListCard title={`Closed in ${monthFmt.format(new Date(Date.UTC(ym.y, ym.m, 1)))}`} empty={closed.size === 0 ? 'No closed days' : undefined}>
            {[...closed.entries()].map(([d, r]) => (
              <CompactRow
                key={d}
                title={`${new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })} ${shortDate(d)}`}
                meta={r ?? undefined}
                swipe={{ label: 'Reopen', onAction: () => unmark.mutate([d]) }}
                value={<button type="button" onClick={() => { setSeveral(false); setChosen([d]); setReason(r ?? '') }} className="-my-2 min-h-11 rounded-full px-3 text-sm font-semibold underline underline-offset-4 hover:bg-foreground/10">Change</button>}
              />
            ))}
          </ListCard>
  )

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Holidays and closed days</h1>

      <PreviewLayout label="Closed days this month" preview={closedList}>
        <section aria-labelledby="month-title" className="rounded-[var(--radius-lg)] border bg-card p-3 sm:p-4 lg:p-4">
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <h2 id="month-title" className="sr-only">{monthFmt.format(new Date(Date.UTC(ym.y, ym.m, 1)))}</h2>
            <DateNav
              unit="month"
              label={monthFmt.format(new Date(Date.UTC(ym.y, ym.m, 1)))}
              onPrev={() => move(-1)}
              onNext={() => move(1)}
              className="!ml-0"
              pick={{ value: iso(ym.y, ym.m, 1), onPick: (d) => { clear(); setYm({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) - 1 }) } }}
            />
            <div className="ml-auto"><CheckField label="Select several days" checked={several} onChange={(e) => toggleSeveral(e.target.checked)} /></div>
          </div>

          <div role="grid" aria-labelledby="month-title" className="grid grid-cols-7 gap-1 sm:gap-2 lg:gap-2">
            {DAY_NAMES.map((d) => <span key={d} role="columnheader" className="pb-1 text-center text-xs font-semibold text-muted-foreground sm:text-left sm:pl-2">{d}</span>)}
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
                  className={`relative flex aspect-square min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-full border p-2 text-center transition-colors ${
                    isClosed ? 'border-[var(--danger)] bg-[color-mix(in_oklab,var(--danger)_22%,transparent)]'
                    : weekly ? 'border-dashed border-[var(--border)] bg-transparent text-muted-foreground'
                    : 'border-transparent bg-secondary hover:bg-foreground/10'
                  } ${on ? '!border-accent ring-2 ring-accent' : ''} ${past && !on ? 'opacity-55' : ''}`}
                >
                  <span className={`text-base font-bold tabular-nums leading-none sm:text-lg ${d === today ? 'grid size-7 place-items-center rounded-full bg-foreground text-background sm:size-8' : ''}`}>{i + 1}</span>
                  {/* Phones: a dot says closed; from tablet the reason (or Closed / Weekly) is written in the day. */}
                  {(isClosed || weekly) && <span aria-hidden="true" className={`size-1.5 rounded-full sm:hidden ${isClosed ? 'bg-[var(--danger)]' : 'bg-muted-foreground'}`} />}
                  {(isClosed || weekly) && (
                    <span aria-hidden="true" className={`hidden w-full truncate text-xs font-semibold sm:block ${isClosed ? 'text-foreground' : ''}`}>
                      {isClosed ? why || 'Closed' : 'Weekly off'}
                    </span>
                  )}
                  {on && <Check size={14} weight="bold" aria-hidden="true" className="absolute right-1.5 top-1.5 hidden text-accent sm:block" />}
                </button>
              )
            })}
          </div>

          <ul aria-label="Key" className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-4 rounded-full border border-[var(--danger)] bg-[color-mix(in_oklab,var(--danger)_22%,transparent)]" />Closed</li>
            <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-4 rounded-full border border-dashed border-[var(--border)]" />Closed every week</li>
            <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-4 rounded-full ring-2 ring-accent" />Chosen</li>
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">{several ? 'Tap the days to close, then save them together.' : 'Tap a day to close it or open it again.'}</p>
          {closures.isError && <p role="alert" className="mt-3 text-sm">Couldn&apos;t load closed days. <button onClick={() => closures.refetch()} className="underline">Try again</button></p>}
        </section>
      </PreviewLayout>

      <WeeklyClosed />

      <Sheet open={sorted.length > 0} onClose={clear} title={heading}>
        <section aria-label="Chosen days" className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {sorted.length > 1
              ? `${sorted.map((d) => Number(d.slice(8))).join(', ')} · ${closedIn.length ? `${closedIn.length} already closed` : 'all open now'}`
              : closed.has(sorted[0]) ? 'Closed on this day.' : 'Open on this day.'}
          </p>
          <Field label="Reason (optional)" name="closure-reason" placeholder="For example Diwali" maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="sheet-row flex flex-wrap items-center gap-3">
            <button type="button" disabled={mark.isPending} onClick={() => mark.mutate({ dates: sorted, reason }, { onSuccess: clear })} className={primaryBtn}>
              {mark.isPending ? <><Spinner />Saving…</> : closedIn.length === sorted.length ? 'Save reason' : sorted.length > 1 ? `Close ${sorted.length} days` : 'Mark closed'}
            </button>
            {closedIn.length > 0 && (
              <button type="button" disabled={unmark.isPending} onClick={() => unmark.mutate(closedIn, { onSuccess: clear })} className={btn('secondary', 'lg')}>
                {closedIn.length > 1 ? `Open ${closedIn.length} days again` : 'Open again'}
              </button>
            )}
          </div>
          {err && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(err, "Couldn't save. Try again.")}</p>}
        </section>
      </Sheet>
    </>
  )
}
