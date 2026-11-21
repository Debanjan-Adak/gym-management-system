import { DownloadSimple, SignIn } from '@phosphor-icons/react'
import { useState } from 'react'
import { Figure } from '@/components/shared/Figure'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, IconAction, ListCard, ListItem } from '@/components/shared/ListCard'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { downloadCsv } from '@/lib/csv'
import { formatAgo, formatDate, formatDateTime, formatDuration, formatTime } from '@/lib/format'
import { useMyAttendanceRange } from './api'
import { todayIST } from './dates'

// Dates are IST 'YYYY-MM-DD' strings. A range includes both ends.
type Preset = 'this' | 'last' | 'three' | 'custom'

const istDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })
const dayOf = (iso: string) => istDay.format(new Date(iso))
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const monthStart = (d: string, back: number) => {
  const [y, m] = d.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 - back, 1))
  return t.toISOString().slice(0, 10)
}

function presetRange(p: Exclude<Preset, 'custom'>, today: string) {
  if (p === 'this') return { from: monthStart(today, 0), to: today }
  if (p === 'last') return { from: monthStart(today, 1), to: addDays(monthStart(today, 0), -1) }
  return { from: monthStart(today, 2), to: today }
}

const span = (ms: number) => formatDuration(new Date(0).toISOString(), new Date(ms).toISOString())
const showDay = (d: string) => formatDate(`${d}T00:00:00+05:30`)
const dateInput = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-3 text-base text-foreground hover:bg-foreground/5 focus:border-foreground'

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <p className="flex h-6 items-center text-base font-extrabold leading-none">{label}</p>
      <Figure value={value} />
    </div>
  )
}

export default function AttendancePage() {
  const [today] = useState(todayIST)
  const [preset, setPreset] = useState<Preset>('this')
  const [range, setRange] = useState(() => presetRange('this', today))
  const valid = range.from <= range.to
  const query = useMyAttendanceRange(range.from, valid ? range.to : range.from)

  const pick = (p: Preset) => {
    if (p === 'custom') return
    setPreset(p)
    setRange(presetRange(p, today))
  }
  const edit = (key: 'from' | 'to', value: string) => {
    if (!value) return
    setPreset('custom')
    setRange((r) => ({ ...r, [key]: value }))
  }

  const rows = query.data ?? []
  const done = rows.filter((s) => s.check_out)
  const totalMs = done.reduce((sum, s) => sum + (Date.parse(s.check_out!) - Date.parse(s.check_in)), 0)
  const days = new Set(rows.map((s) => dayOf(s.check_in))).size

  const exportCsv = () =>
    downloadCsv(`visits-${range.from}-to-${range.to}.csv`, [
      ['Date', 'In', 'Out', 'Minutes', 'Note'],
      ...rows.map((s) => [
        dayOf(s.check_in),
        formatTime(s.check_in),
        s.check_out ? formatTime(s.check_out) : '',
        s.check_out ? Math.round((Date.parse(s.check_out) - Date.parse(s.check_in)) / 60000) : '',
        !s.check_out ? 'Inside now' : s.status === 'MANUALLY_CLOSED' ? 'Auto-closed after 12 hours' : '',
      ]),
    ])

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Attendance</h1>

      <section aria-label="Dates" className="mb-[var(--tile-gap)] flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
        <div className="overflow-x-auto">
          <FilterTabs
            label="Pick dates"
            value={preset}
            onChange={pick}
            tabs={[{ id: 'this', label: 'This month' }, { id: 'last', label: 'Last month' }, { id: 'three', label: 'Last 3 months' }]}
          />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:max-w-md">
          <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
            From
            <input type="date" value={range.from} max={today} onChange={(e) => edit('from', e.target.value)} className={dateInput} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
            To
            <input type="date" value={range.to} max={today} onChange={(e) => edit('to', e.target.value)} className={dateInput} />
          </label>
        </div>
        {!valid && <p role="alert" className="text-sm text-[var(--danger)]">The start date is after the end date.</p>}
      </section>

      {!valid ? null : query.isPending ? (
        <ListSkeleton rows={4} />
      ) : query.isError ? (
        <div role="alert" className="rounded-[var(--radius-lg)] border p-5">
          <p className="font-semibold">Couldn&apos;t load your visits</p>
          <button onClick={() => query.refetch()} className="mt-3 rounded-full border px-5 text-sm">Try again</button>
        </div>
      ) : (
        <>
          <div className="mb-[var(--tile-gap)] grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
            <Tile label="Visits" value={String(rows.length)} />
            <Tile label="Days" value={String(days)} />
            <Tile label="Total time" value={span(totalMs)} />
            <Tile label="Average visit" value={span(done.length ? totalMs / done.length : 0)} />
          </div>

          <ListCard
            title={`${showDay(range.from)} to ${showDay(range.to)}`}
            actions={
              rows.length > 0 && (
                <IconAction label="Download CSV" onClick={exportCsv}>
                  <DownloadSimple size={22} aria-hidden="true" />
                </IconAction>
              )
            }
            empty={rows.length === 0 ? 'No visits in these dates' : undefined}
          >
            {rows.map((s) => (
              <ListItem
                key={s.id}
                avatar={<Avatar><SignIn size={22} /></Avatar>}
                who={formatDateTime(s.check_in)}
                aside={
                  s.check_out ? (
                    <span className="font-dot text-xl leading-none">{formatDuration(s.check_in, s.check_out)}</span>
                  ) : (
                    <span className="rounded-full bg-[var(--success)] px-3 py-1 font-dot text-sm text-black">Inside now</span>
                  )
                }
                date={`In ${formatTime(s.check_in)} · Out ${s.check_out ? formatTime(s.check_out) : 'not yet'}`}
                ago={formatAgo(s.check_in)}
                content={s.status === 'MANUALLY_CLOSED' ? 'Auto-closed after 12 hours' : undefined}
              />
            ))}
          </ListCard>
        </>
      )}
    </>
  )
}
