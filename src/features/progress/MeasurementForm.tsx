import { useState } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { useAuth } from '@/features/auth/AuthProvider'
import { mondayOf, todayIst } from '@/features/owner/ist'
import { PARAMS, TAPE, useLogMeasurement, type Measurement, type MeasurementInput, type ParamKey } from './progress-api'

const input = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-4 text-base text-foreground transition-[border-color,background-color] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] placeholder:text-[var(--text-faint)] hover:bg-foreground/5 focus:border-foreground disabled:opacity-50'

const empty = () => Object.fromEntries(PARAMS.map((p) => [p.key, ''])) as Record<ParamKey, string>

/** Add today's numbers. `self`: the member logs their own (weight once a week, tape once a month);
 *  otherwise the assigned trainer logs for the client, any time. */
export function MeasurementForm({ memberId, self, rows }: { memberId: string; self: boolean; rows: Measurement[] }) {
  const log = useLogMeasurement(memberId)
  const uid = useAuth().session?.user.id
  const [values, setValues] = useState(empty)
  const [saved, setSaved] = useState(false)

  const today = todayIst()
  const mine = self ? rows.filter((r) => r.recorded_by === uid) : []
  const weightLocked = mine.some((r) => r.weight_kg != null && r.measured_on >= mondayOf(today))
  const tapeLocked = mine.some((r) => TAPE.some((k) => r[k] != null) && r.measured_on >= `${today.slice(0, 7)}-01`)
  const locked = (k: ParamKey) => (k === 'weight_kg' ? weightLocked : tapeLocked)

  const parsed: MeasurementInput = {}
  const bad: ParamKey[] = []
  for (const p of PARAMS) {
    const s = values[p.key].trim().replace(',', '.')
    if (s === '' || locked(p.key)) continue
    const n = Number(s)
    if (Number.isFinite(n) && n >= p.min && n <= p.max) parsed[p.key] = Math.round(n * 10) / 10
    else bad.push(p.key)
  }
  const ready = Object.keys(parsed).length > 0 && bad.length === 0

  return (
    <form
      className="flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (!ready) return
        setSaved(false)
        log.mutate({ self, values: parsed }, { onSuccess: () => { setValues(empty()); setSaved(true) } })
      }}
    >
      <h2 className="text-lg font-extrabold leading-none">Add measurements</h2>
      <p className="text-sm text-muted-foreground">Fill only what you measured today. For cm, measure around the widest part.</p>
      {self && (weightLocked || tapeLocked) && (
        <p className="text-sm text-muted-foreground">
          {weightLocked && 'Weight is done for this week. '}
          {tapeLocked && 'Body measurements are done for this month.'}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        {PARAMS.map((p) => {
          const id = `m-${p.key}`
          const isBad = bad.includes(p.key)
          return (
            <div key={p.key} className={`flex flex-col gap-1.5 ${p.key === 'weight_kg' ? 'col-span-2' : ''}`}>
              <label htmlFor={id} className="text-sm text-muted-foreground">{p.label} ({p.unit})</label>
              <input
                id={id}
                inputMode="decimal"
                placeholder={p.unit}
                disabled={locked(p.key)}
                value={values[p.key]}
                aria-invalid={isBad}
                onChange={(e) => setValues((v) => ({ ...v, [p.key]: e.target.value }))}
                className={input}
              />
              {isBad && <p role="alert" className="text-xs text-[var(--danger)]">Between {p.min} and {p.max}</p>}
            </div>
          )
        })}
      </div>
      {log.isError && <p role="alert" className="text-sm text-[var(--danger)]">{log.error.message || "Couldn't save. Try again."}</p>}
      {saved && !log.isError && <p className="text-sm text-[var(--success)]">Saved</p>}
      <button type="submit" disabled={!ready || log.isPending} className={primaryBtn}>{log.isPending ? 'Saving…' : 'Save'}</button>
    </form>
  )
}
