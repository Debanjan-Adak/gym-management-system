import { Field } from '@/components/shared/Field'
import type { Pr, PrInput, Unit } from './pr-api'

/** What is typed for one record, before it is checked. */
export type Draft = { weight: string; reps: string; min: string; sec: string; km: string }
export const EMPTY: Draft = { weight: '', reps: '', min: '', sec: '', km: '' }
export const draftOf = (p: Pr): Draft => ({
  weight: p.weight_kg?.toString() ?? '', reps: p.reps?.toString() ?? '',
  min: p.duration_seconds ? String(Math.floor(p.duration_seconds / 60)) : '', sec: p.duration_seconds ? String(p.duration_seconds % 60) : '',
  km: p.distance_m ? String(p.distance_m / 1000) : '',
})

const num = (s: string) => (s.trim() === '' ? 0 : Number(s))

/** The record to save, or what is still missing. */
export function readDraft(unit: Unit, d: Draft, achieved_on: string): PrInput | string {
  const base = { weight_kg: null, reps: null, duration_seconds: null, distance_m: null, achieved_on, note: null }
  if (unit === 'WEIGHT_REPS') {
    const w = num(d.weight), r = Math.round(num(d.reps))
    return w > 0 || r > 0 ? { ...base, weight_kg: w > 0 ? w : null, reps: r > 0 ? r : null } : 'Enter a weight, the reps, or both.'
  }
  if (unit === 'TIME') {
    const s = Math.round(num(d.min) * 60 + num(d.sec))
    return s > 0 ? { ...base, duration_seconds: s } : 'Enter the time.'
  }
  const m = Math.round(num(d.km) * 1000)
  return m > 0 ? { ...base, distance_m: m } : 'Enter the distance.'
}

/** Weight and reps, a time, or a distance: the fields follow the exercise's unit. `name` tells the fields of two exercises apart. */
/** `stepping`: the phone key says Next, or Done on the last field. */
export function RecordFields({ unit, value, name, stepping, onChange }: { unit: Unit; value: Draft; name: string; stepping?: boolean; onChange: (d: Draft) => void }) {
  const field = (key: keyof Draft, label: string, decimal?: boolean, max?: string) => (
    <Field id={`${name}-${key}`} label={label} type="number" inputMode={decimal ? 'decimal' : 'numeric'} min="0" max={max} step={decimal ? 'any' : '1'}
      enterKeyHint={!stepping ? undefined : key === 'weight' || key === 'min' ? 'next' : 'done'}
      value={value[key]} onChange={(e) => onChange({ ...value, [key]: e.target.value })} />
  )
  if (unit === 'DISTANCE') return field('km', 'Distance (km)', true)
  return (
    <div className="grid grid-cols-2 gap-4">
      {unit === 'WEIGHT_REPS' ? <>{field('weight', 'Weight (kg)', true)}{field('reps', 'Reps')}</> : <>{field('min', 'Minutes')}{field('sec', 'Seconds', undefined, '59')}</>}
    </div>
  )
}
