import { useSearchParams } from 'react-router'
import { addDays, mondayOf, todayIst } from './ist'

// The one period of the Attendance page. It lives in the address with every filter, so a refresh or a shared link shows the same list.

export type RangeKind = 'today' | 'yesterday' | 'week' | 'month' | '30d' | 'custom'
export const RANGES: { value: RangeKind; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'custom', label: 'Pick dates' },
]
const isDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s)

export function rangeOf(params: URLSearchParams, today: string): { kind: RangeKind; from: string; to: string } {
  const kind = RANGES.find((r) => r.value === params.get('range'))?.value ?? 'week'
  if (kind === 'yesterday') return { kind, from: addDays(today, -1), to: addDays(today, -1) }
  if (kind === 'week') return { kind, from: mondayOf(today), to: addDays(mondayOf(today), 6) }
  if (kind === 'month') {
    const from = `${today.slice(0, 7)}-01`
    return { kind, from, to: addDays(`${addDays(from, 31).slice(0, 7)}-01`, -1) }
  }
  if (kind === '30d') return { kind, from: addDays(today, -29), to: today }
  if (kind === 'custom') {
    const from = isDate(params.get('from')) ? params.get('from')! : addDays(today, -29)
    const to = isDate(params.get('to')) ? params.get('to')! : today
    return { kind, from, to: to < from ? from : to }
  }
  return { kind, from: today, to: today }
}

export function useFilters() {
  const [params, setParams] = useSearchParams()
  const range = rangeOf(params, todayIst())
  const get = (k: string, allowed: readonly string[], fallback: string) => {
    const v = params.get(k)
    return v && allowed.includes(v) ? v : fallback
  }
  const set = (patch: Record<string, string | null>) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === '') n.delete(k)
        else n.set(k, v)
      }
      return n
    }, { replace: true })
  const clear = (keys: string[]) => set(Object.fromEntries(keys.map((k) => [k, null])))
  const setKind = (kind: RangeKind) => set({ range: kind === 'week' ? null : kind, from: kind === 'custom' ? range.from : null, to: kind === 'custom' ? range.to : null })
  const setDates = (from: string, to: string) => set({ range: 'custom', from, to })
  const raw = params.get('hour')
  const hour = raw && /^\d{1,2}$/.test(raw) && Number(raw) < 24 ? Number(raw) : null
  return { params, get, set, clear, setKind, setDates, hour, ...range }
}
export type Filters = ReturnType<typeof useFilters>
