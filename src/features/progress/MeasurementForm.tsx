import { useState } from 'react'
import { Field, primaryBtn } from '@/components/shared/Field'
import { useUnsaved } from '@/components/shared/Window'
import { toast } from '@/lib/toast'
import { useAuth } from '@/features/auth/AuthProvider'
import { mondayOf, todayIst } from '@/features/owner/ist'
import { actionError } from '@/features/staff/staff-api'
import { PARAMS, TAPE, useLogMeasurement, type Measurement, type MeasurementInput, type ParamKey } from './progress-api'
import { Spinner } from '@/components/ui/spinner'

const empty = () => Object.fromEntries(PARAMS.map((p) => [p.key, ''])) as Record<ParamKey, string>

/** Add today's numbers. `self`: the member logs their own (weight once a week, tape once a month);
 *  otherwise the assigned trainer logs for the client, any time. */
export function MeasurementForm({ memberId, self, rows, onDone }: { memberId: string; self: boolean; rows: Measurement[]; onDone?: () => void }) {
  const log = useLogMeasurement(memberId)
  const uid = useAuth().session?.user.id
  const [values, setValues] = useState(empty)
  // A range message waits until the field is left: "1" on the way to "18" is not wrong yet.
  const [left, setLeft] = useState<Partial<Record<ParamKey, boolean>>>({})
  useUnsaved(Object.values(values).some((v) => v.trim() !== ''))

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
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        // A save pressed with a value out of range says which, even if the field was never left.
        if (!ready) return setLeft(Object.fromEntries(bad.map((k) => [k, true])))
        log.mutate({ self, values: parsed }, { onSuccess: () => { setValues(empty()); setLeft({}); toast({ tone: 'done', title: 'Measurements saved' }); onDone?.() } })
      }}
    >
      {self && (weightLocked || tapeLocked) && (
        <p className="text-base text-muted-foreground">
          {weightLocked && 'Weight done this week. '}
          {tapeLocked && 'Tape done this month.'}
        </p>
      )}
      <div className="grid grid-cols-2 items-start gap-4">
        {PARAMS.map((p) => (
          <div key={p.key} className={p.key === 'weight_kg' ? 'col-span-2' : ''}>
            <Field
              id={`m-${p.key}`}
              label={`${p.label} (${p.unit})`}
              inputMode="decimal"
              autoComplete="off"
              disabled={locked(p.key)}
              value={values[p.key]}
              error={left[p.key] && bad.includes(p.key) ? `Between ${p.min} and ${p.max}` : undefined}
              onChange={(e) => { setValues((v) => ({ ...v, [p.key]: e.target.value })); setLeft((l) => ({ ...l, [p.key]: false })) }}
              onBlur={() => setLeft((l) => ({ ...l, [p.key]: true }))}
            />
          </div>
        ))}
      </div>
      {log.isError && <p role="alert" className="text-base text-[var(--danger)]">{actionError(log.error, 'Couldn’t save. Try again.')}</p>}
      <button type="submit" disabled={(!ready && !bad.length) || log.isPending} className={primaryBtn}>{log.isPending ? <><Spinner />Saving…</> : 'Save measurements'}</button>
    </form>
  )
}
