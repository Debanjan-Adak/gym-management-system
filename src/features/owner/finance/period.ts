import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { addDays, mondayOf, todayIst } from '../ist'
import type { Range } from '../finance-api'

// The period picker shared by Payments and Reports. The choice lives in the address (?period=week|month|custom&from=&to=)
// so a refresh or a shared link shows the same range.

export type PeriodKind = 'week' | 'month' | 'custom'
const KINDS: PeriodKind[] = ['week', 'month', 'custom']
const isDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s)

const monthEnd = (first: string) => {
  const d = new Date(`${first}T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + 1, 0)
  return d.toISOString().slice(0, 10)
}

const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' })

/** "17–23 Nov", "1–30 Nov 2026", "28 Oct – 3 Nov", "28 Dec 2025 – 3 Jan 2026". */
export function rangeLabel({ from, to }: Range, withYear: boolean) {
  const sameYear = from.slice(0, 4) === to.slice(0, 4)
  const year = withYear || !sameYear || from.slice(0, 4) !== todayIst().slice(0, 4)
  const d = (iso: string) => String(Number(iso.slice(8, 10)))
  const mon = (iso: string) => part(iso, { month: 'short' })
  if (from === to) return `${d(from)} ${mon(from)}${year ? ` ${from.slice(0, 4)}` : ''}`
  if (from.slice(0, 7) === to.slice(0, 7)) return `${d(from)}–${d(to)} ${mon(to)}${year ? ` ${to.slice(0, 4)}` : ''}`
  if (sameYear) return `${d(from)} ${mon(from)} – ${d(to)} ${mon(to)}${year ? ` ${to.slice(0, 4)}` : ''}`
  return `${d(from)} ${mon(from)} ${from.slice(0, 4)} – ${d(to)} ${mon(to)} ${to.slice(0, 4)}`
}

export function usePeriod() {
  const [params, setParams] = useSearchParams()
  const today = todayIst()
  const raw = params.get('period') as PeriodKind | null
  const kind: PeriodKind = raw && KINDS.includes(raw) ? raw : 'month'
  // `back` counts whole weeks or months before this one, so the arrows can step through past periods.
  const backRaw = Number(params.get('back'))
  const back = kind !== 'custom' && Number.isInteger(backRaw) && backRaw > 0 ? backRaw : 0
  let range: Range
  if (kind === 'week') {
    const mon = addDays(mondayOf(today), -7 * back)
    range = { from: mon, to: addDays(mon, 6) }
  } else if (kind === 'month') {
    const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`)
    d.setUTCMonth(d.getUTCMonth() - back)
    const first = d.toISOString().slice(0, 10)
    range = { from: first, to: monthEnd(first) }
  } else {
    const from = isDate(params.get('from')) ? params.get('from')! : addDays(today, -29)
    const toRaw = isDate(params.get('to')) ? params.get('to')! : today
    range = { from, to: toRaw < from ? from : toRaw }
  }
  const label = rangeLabel(range, kind !== 'week' || back > 0)
  const update = (patch: Record<string, string | null>) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        for (const [k, v] of Object.entries(patch)) {
          if (v === null) next.delete(k)
          else next.set(k, v)
        }
        return next
      },
      { replace: true },
    )
  const [justCustom, setJustCustom] = useState(false) // chosen here, not from a link: its calendar opens at once
  const setKind = (k: PeriodKind) => {
    setJustCustom(k === 'custom')
    update(k === 'custom' ? { period: k, from: range.from, to: range.to, back: null } : { period: k, from: null, to: null, back: null })
  }
  const setCustom = (r: Partial<Range>) => update({ period: 'custom', from: r.from ?? range.from, to: r.to ?? range.to })
  const step = (n: number) => update({ back: back + n > 0 ? String(back + n) : null })
  return { kind, justCustom, range, label, setKind, setCustom, params, update, back, step }
}
