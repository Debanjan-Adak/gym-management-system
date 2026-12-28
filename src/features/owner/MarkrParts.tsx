import { ArrowRight, WhatsappLogo } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { btn } from '@/components/shared/styles'
import { useGymProfile } from '@/features/public/api'
import { birthdayText, dueText, hello, planText } from '@/features/staff/comms/wa-text'
import { waHref } from '@/lib/contact'
import { isMoney } from '@/lib/format'

// The answers of markr. Intelligence as parts of this app instead of a wall of text. The records come from the database, not
// from the model, and each kind of record has one part here: figures, a chart, one person, or a short list. Nothing is sent
// or changed by an answer; a person presses the button.

export type Table = { id: string; title: string; columns: string[]; rows: (string | number | null)[][]; total: number }
type Cell = string | number | null

const NAMES = ['Name', 'Member', 'Title', 'Trainer', 'Staff', 'Machine']
const FIGURES = ['Balance', 'Amount', 'To pay', 'Days left', 'Birthday', 'Visits', 'Client visits', 'Average', 'Plan ends', 'Status']
/** Money is green; money still owed is in the danger colour. */
const moneyText = (column: string, v: Cell) => (!isMoney(v) ? '' : column === 'Balance' || column === 'Unpaid' ? (v === '₹0' ? '' : 'text-[var(--danger)]') : 'text-[var(--money-text)]')
const blank = (v: Cell | undefined) => v == null || v === '' || v === '–' || v === 0

export function layout(t: Table) {
  const title = Math.max(0, t.columns.findIndex((c) => NAMES.includes(c)))
  const figure = FIGURES.map((f) => t.columns.indexOf(f)).find((i) => i >= 0 && i !== title) ?? -1
  const phone = t.columns.indexOf('Phone')
  return { title, phone, figure, rest: t.columns.map((_, i) => i).filter((i) => i !== title && i !== figure && i !== phone && t.columns[i] !== 'Email') }
}

/** Where the full page for each kind of record is. */
const PAGE: Record<string, { to: string; label: string }> = {
  dues: { to: '/owner/dues', label: 'Open dues' }, expiring: { to: '/owner/dues', label: 'Open renewals' }, payments: { to: '/owner/payments', label: 'Open payments' },
  members: { to: '/owner/members', label: 'Open members' }, member: { to: '/owner/members', label: 'Open members' }, inactive: { to: '/owner/messages', label: 'Open messages' },
  hours: { to: '/owner/attendance', label: 'Open attendance' }, visits: { to: '/owner/attendance', label: 'Open attendance' }, overview: { to: '/owner/reports', label: 'Open reports' },
  complaints: { to: '/owner/complaints', label: 'Open complaints' }, equipment: { to: '/owner/equipment', label: 'Open equipment' }, expenses: { to: '/owner/expenses', label: 'Open expenses' },
  registrations: { to: '/owner/registrations', label: 'Open registrations' }, staff: { to: '/owner/team', label: 'Open team' }, trainers: { to: '/owner/team', label: 'Open team' },
}

/** The headline of a list: its total in rupees when the title carries one, else how many there are. */
function headline(t: Table) {
  const money = /₹[\d,.]+/.exec(t.title)?.[0]
  const name = t.title.replace(/\s*\(\d+\)$/, '').replace(/[:,]\s*₹.*$/, '')
  return { name, figure: money ?? String(t.total), note: money ? `${t.total} ${t.total === 1 ? 'record' : 'records'}` : undefined }
}

const card = 'kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4'
const Head = ({ t }: { t: Table }) => {
  const h = headline(t)
  return (
    <div className="flex items-end justify-between gap-4">
      <h3 className="min-w-0 text-base font-bold leading-6">{h.name}{h.note && <span className="kit-note block font-normal">{h.note}</span>}</h3>
      <p className={`shrink-0 text-2xl font-extrabold leading-8 tabular-nums ${moneyText(t.id === 'dues' ? 'Balance' : 'Amount', h.figure)}`}>{h.figure}</p>
    </div>
  )
}

/** The gym's figures: the four that matter as tiles beside what they were before, the rest under one row. */
function Figures({ t }: { t: Table }) {
  const main = ['Money collected', 'Net', 'Visits', 'Members (active plan)'].map((n) => t.rows.find((r) => r[0] === n)).filter((r) => r != null)
  const rest = t.rows.filter((r) => !main.includes(r))
  const tones = ['orange', 'yellow', 'lilac', 'pink']
  return (
    <div className="flex flex-col gap-2">
      <dl className="grid grid-cols-2 gap-2">
        {main.map((r, i) => (
          <div key={String(r[0])} className={`kit-tone-${isMoney(r[1]) ? 'money' : tones[i]} kit-card flex min-h-28 min-w-0 flex-col justify-between gap-2 rounded-[var(--radius-lg)] p-4`}>
            <dt className="text-base font-bold leading-5">{String(r[0]).replace('Money collected', 'Collected').replace('Members (active plan)', 'Members')}</dt>
            <dd><span className="block text-xl font-extrabold leading-7 tabular-nums [overflow-wrap:anywhere]">{r[1]}</span><span className="kit-note block text-base leading-6">{blank(r[2]) ? 'With a plan' : `Was ${r[2]}`}</span></dd>
          </div>
        ))}
      </dl>
      <details className={`group ${card} !p-0`}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center px-4 text-base font-bold [&::-webkit-details-marker]:hidden"><span className="group-open:hidden">More figures</span><span className="hidden group-open:inline">Fewer figures</span></summary>
        <dl className="divide-y divide-[var(--border-strong)] px-4 pb-2">
          {rest.map((r) => <div key={String(r[0])} className="flex min-h-12 items-center justify-between gap-4 text-base"><dt className="kit-note">{r[0]}</dt><dd className={`font-bold tabular-nums ${moneyText('Amount', r[1])}`}>{r[1]}</dd></div>)}
        </dl>
      </details>
    </div>
  )
}

/** Busy hours in the order of the day, longest bar first to the eye. */
function Hours({ t }: { t: Table }) {
  const at = (h: Cell) => { const [n, half] = String(h).split(' '); return (Number(n) % 12) + (half === 'pm' ? 12 : 0) }
  const rows = [...t.rows].sort((a, b) => at(a[0]) - at(b[0]))
  const top = Math.max(1, ...rows.map((r) => Number(r[1])))
  const busiest = t.rows[0]
  if (!busiest) return <List t={t} />
  return (
    <section aria-label="Busy hours" className={card}>
      <div className="flex items-end justify-between gap-4"><h3 className="text-base font-bold leading-6">Busiest hour</h3><p className="text-2xl font-extrabold leading-8">{busiest[0]}</p></div>
      <ul className="mt-4 flex flex-col gap-1">
        {rows.map((r) => (
          <li key={String(r[0])} className="flex items-center gap-3 text-base">
            <span className="w-14 shrink-0 tabular-nums">{r[0]}</span>
            <span aria-hidden="true" className="h-4 flex-1"><span className={`block h-full min-w-4 rounded-full ${r === busiest ? 'bg-accent' : 'bg-foreground/30'}`} style={{ width: `${(Number(r[1]) / top) * 100}%` }} /></span>
            <span className="w-8 shrink-0 text-right font-bold tabular-nums">{r[1]}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** One person: who they are, then every fact there is. */
function Person({ t, text }: { t: Table; text: string }) {
  const l = layout(t)
  const r = t.rows[0]
  const wa = l.phone >= 0 ? waHref(String(r[l.phone] ?? ''), text) : null
  return (
    <section aria-label={String(r[l.title])} className={card}>
      <h3 className="text-xl font-extrabold leading-7">{r[l.title]}</h3>
      <dl className="mt-2 divide-y divide-[var(--border-strong)]">
        {t.columns.map((c, i) => i !== l.title && c !== 'Email' && !(blank(r[i]) && c !== 'Visits') && (
          <div key={c} className="flex min-h-12 items-center justify-between gap-4 text-base"><dt className="kit-note">{c}</dt><dd className={`min-w-0 text-right font-bold tabular-nums [overflow-wrap:anywhere] ${moneyText(c, r[i])}`}>{r[i]}</dd></div>
        ))}
      </dl>
      {wa && <a href={wa} target="_blank" rel="noreferrer" className={btn('secondary', 'lg', 'mt-2 w-full')}><WhatsappLogo weight="fill" aria-hidden="true" />WhatsApp</a>}
    </section>
  )
}

/** Up to five records, one short line each, with the message already written for the people in it. */
function List({ t, text }: { t: Table; text?: (r: Cell[]) => string }) {
  const [all, setAll] = useState(false)
  const l = layout(t)
  const rows = all ? t.rows : t.rows.slice(0, 5)
  return (
    <section aria-label={t.title} className={card}>
      <Head t={t} />
      {rows.length > 0 && (
        <ul className="mt-2 divide-y divide-[var(--border-strong)]">
          {rows.map((r, i) => {
            const wa = l.phone >= 0 ? waHref(String(r[l.phone] ?? ''), text?.(r)) : null
            const j = l.rest.find((x) => !blank(r[x]))
            const late = t.columns.indexOf('Days overdue')
            const line = late >= 0 ? (blank(r[late]) ? 'Not late yet' : `${r[late]} ${r[late] === 1 ? 'day' : 'days'} late`) : j === undefined ? null : /^(Plan|Issue|By|Method|Category|Conditions|Type)$/.test(t.columns[j]) ? r[j] : `${t.columns[j]} ${r[j]}`
            return (
              <li key={i} className="flex min-h-16 items-center gap-2 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-bold leading-6">{r[l.title] ?? '–'}</span>
                  {line && <span className="kit-note block truncate text-base leading-6">{line}</span>}
                </span>
                {l.figure >= 0 && <span className={`shrink-0 text-right text-base font-bold tabular-nums ${moneyText(t.columns[l.figure], r[l.figure])}`}>{t.columns[l.figure] === 'Days left' && !blank(r[l.figure]) ? (Number(r[l.figure]) > 0 ? `${Number(r[l.figure]) + 1} days` : 'Today') : (r[l.figure] ?? '–')}</span>}
                {wa && <a href={wa} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${r[l.title] ?? 'this person'}`} className="-mr-2 grid size-12 shrink-0 place-items-center rounded-full hover:bg-foreground/10"><WhatsappLogo size={24} weight="fill" color="#25D366" aria-hidden="true" /></a>}
              </li>
            )
          })}
        </ul>
      )}
      {t.rows.length > 5 && <button type="button" onClick={() => setAll((v) => !v)} className={btn('secondary', 'lg', 'mt-2 w-full')}>{all ? 'Show fewer' : `Show all ${t.rows.length}`}</button>}
      {all && t.total > t.rows.length && <p className="kit-note mt-2 text-base">The first {t.rows.length} of {t.total}</p>}
    </section>
  )
}

/** Picks the part for a table, then offers the page behind it. */
export function Answer({ table: t, onLeave }: { table: Table; onLeave: () => void }) {
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const col = (r: Cell[], name: string) => r[t.columns.indexOf(name)]
  const first = (r: Cell[]) => String(r[layout(t).title] ?? '')
  const text = (r: Cell[]) =>
    t.id === 'dues' ? dueText(first(r), Number(String(col(r, 'Balance')).replace(/[^\d.]/g, '')), String(col(r, 'Invoice')), String(col(r, 'Due')), gym)
    : t.id === 'expiring' ? planText(first(r), String(col(r, 'Plan')), Number(col(r, 'Days left')), gym)
    : t.id === 'birthdays' ? birthdayText(first(r), gym)
    : hello(first(r), gym)
  const page = PAGE[t.id]
  return (
    <div className="flex flex-col gap-2">
      {t.id === 'overview' ? <Figures t={t} /> : t.id === 'hours' ? <Hours t={t} /> : t.id === 'member' && t.rows.length === 1 ? <Person t={t} text={text(t.rows[0])} /> : <List t={t} text={text} />}
      {page && <Link to={page.to} onClick={onLeave} className={btn('quiet', 'lg', 'self-start')}>{page.label}<ArrowRight size={20} weight="bold" aria-hidden="true" /></Link>}
    </div>
  )
}
