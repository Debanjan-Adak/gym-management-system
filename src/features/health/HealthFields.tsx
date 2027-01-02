import { WarningCircle } from '@phosphor-icons/react'
import { Field, TextAreaField } from '@/components/shared/Field'
import type { FormValues, Question } from './health-questions'
import { pickByKey, tabStop } from '@/lib/roving'
import { btn } from '@/components/shared/styles'

// Renders a list of health questions. Choices are chips, not dropdowns: one tap, all options visible, easy on a phone.

type Props = {
  questions: Question[]
  values: FormValues
  errors: Record<string, string>
  onChange: (key: string, value: string | string[]) => void
  /** Prefix for element ids, so two forms on one page never share an id. */
  idPrefix?: string
}

const chip = btn('secondary', 'lg', 'aria-checked:bg-accent aria-checked:text-accent-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground')

function Label({ id, q }: { id: string; q: Question }) {
  return (
    <div className="flex flex-col gap-1">
      <span id={id} className="text-base font-bold">{q.label}</span>
      {q.hint && <span className="text-base text-muted-foreground">{q.hint}</span>}
    </div>
  )
}

function Err({ id, text }: { id: string; text?: string }) {
  return text ? (
    <div id={id} role="alert" className="odl-field">
      <p className="odl-error"><WarningCircle size={16} aria-hidden="true" /><span>{text}</span></p>
    </div>
  ) : null
}

/** One-of chips with radio semantics. */
function Radio({ labelId, options, value, onPick, invalid, errId }: { labelId: string; options: { value: string; label: string }[]; value: string; onPick: (v: string) => void; invalid?: boolean; errId: string }) {
  const stop = tabStop(options.map((o) => o.value), value)
  return (
    <div role="radiogroup" aria-labelledby={labelId} aria-describedby={invalid ? errId : undefined} aria-invalid={invalid} onKeyDown={pickByKey} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} tabIndex={o.value === stop ? 0 : -1} onClick={() => onPick(o.value)} className={chip}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// The question with its Yes and No beside it, so ten of them stay short on a phone; what they add goes under both.
const YES_NO_ROW = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 [&>[role=alert]]:col-span-2'
const YES_NO = [{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }]

export function HealthFields({ questions, values, errors, onChange, idPrefix = 'h' }: Props) {
  return (
    <div className="flex flex-col gap-6">
      {questions.map((q) => {
        if (q.showIf && !q.showIf(values)) return null
        const id = `${idPrefix}-${q.key}`
        const err = errors[q.key]
        const errId = `${id}-err`
        const str = (values[q.key] as string) ?? ''

        switch (q.kind) {
          case 'text':
            return <Field key={q.key} id={id} label={q.label} maxLength={q.max} placeholder={q.placeholder} value={str} error={err} onChange={(e) => onChange(q.key, e.target.value)} />
          case 'textarea':
            return <TextAreaField key={q.key} id={id} label={q.label} maxLength={q.max} rows={3} value={str} error={err} onChange={(e) => onChange(q.key, e.target.value)} />
          case 'phone':
            return <Field key={q.key} id={id} label={q.label} type="tel" inputMode="tel" placeholder="10 digits" value={str} error={err} onChange={(e) => onChange(q.key, e.target.value)} />
          case 'date':
            return <Field key={q.key} id={id} label={q.label} type="date" value={str} error={err} onChange={(e) => onChange(q.key, e.target.value)} />
          case 'bp':
            return <Field key={q.key} id={id} label={q.label} inputMode="numeric" placeholder="120/80" value={str} error={err} onChange={(e) => onChange(q.key, e.target.value)} />
          case 'number':
            return (
              <div key={q.key} className="flex flex-col gap-2">
                <label htmlFor={id} className="flex flex-col gap-1">
                  <span className="text-base font-bold">{q.label}</span>
                  {q.hint && <span className="text-base text-muted-foreground">{q.hint}</span>}
                </label>
                <div className="relative">
                  <input
                    id={id}
                    type="number"
                    inputMode="decimal"
                    min={q.min}
                    max={q.max}
                    step={q.step ?? 1}
                    value={str}
                    aria-invalid={!!err}
                    aria-describedby={err ? errId : undefined}
                    onChange={(e) => onChange(q.key, e.target.value)}
                    className="h-12 w-full rounded-full border border-[var(--border-strong)] bg-background pl-4 pr-20 text-base tabular-nums text-foreground transition-[border-color,background-color] duration-[var(--dur-fast)] hover:bg-foreground/5 focus:border-foreground"
                  />
                  <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-base text-muted-foreground">{q.unit}</span>
                </div>
                <Err id={errId} text={err} />
              </div>
            )
          case 'choice':
          case 'yesno':
            return (
              <div key={q.key} className={q.kind === 'yesno' ? YES_NO_ROW : 'flex flex-col gap-2'}>
                <Label id={`${id}-l`} q={q} />
                <Radio
                  labelId={`${id}-l`}
                  options={q.kind === 'yesno' ? YES_NO : q.options}
                  value={str}
                  invalid={!!err}
                  errId={errId}
                  // Optional choices can be cleared by tapping the picked one again.
                  onPick={(v) => onChange(q.key, !q.required && v === str ? '' : v)}
                />
                <Err id={errId} text={err} />
              </div>
            )
          case 'yesdetail': {
            const yn = (values[`${q.key}__yn`] as string) ?? ''
            return (
              <div key={q.key} className={YES_NO_ROW}>
                <Label id={`${id}-l`} q={q} />
                <Radio labelId={`${id}-l`} options={YES_NO} value={yn} invalid={!!err && !yn} errId={errId} onPick={(v) => onChange(`${q.key}__yn`, v)} />
                {yn === 'yes' && (
                  <input
                    id={id}
                    aria-labelledby={`${id}-l`}
                    aria-invalid={!!err}
                    maxLength={300}
                    placeholder={q.placeholder}
                    value={str}
                    onChange={(e) => onChange(q.key, e.target.value)}
                    className="col-span-2 h-12 min-w-0 rounded-full border border-[var(--border-strong)] bg-background px-4 text-base text-foreground placeholder:text-[var(--text-faint)] focus:border-foreground"
                  />
                )}
                <Err id={errId} text={err} />
              </div>
            )
          }
          case 'multi': {
            const picked = (values[q.key] as string[]) ?? []
            const toggle = (v: string) => {
              if (v === 'NONE') return onChange(q.key, picked.includes('NONE') ? [] : ['NONE'])
              const rest = picked.filter((x) => x !== 'NONE')
              onChange(q.key, rest.includes(v) ? rest.filter((x) => x !== v) : [...rest, v])
            }
            const all = q.none ? [{ value: 'NONE', label: q.none }, ...q.options] : q.options
            const chips = (options: typeof all) => (
              <div className="flex flex-wrap gap-2">
                {options.map((o) => (
                  <button key={o.value} type="button" aria-pressed={picked.includes(o.value)} onClick={() => toggle(o.value)} className={chip}>
                    {o.label}
                  </button>
                ))}
              </div>
            )
            return (
              <div key={q.key} role="group" aria-labelledby={`${id}-l`} aria-describedby={err ? errId : undefined} data-invalid={err ? '' : undefined} className="flex flex-col gap-2">
                <Label id={`${id}-l`} q={q} />
                {q.groups ? q.groups.map(([title, values]) => (
                  <div key={title} role="group" aria-label={title} className="flex flex-col gap-2 not-first-of-type:mt-2">
                    <p className="text-base text-muted-foreground" aria-hidden="true">{title}</p>
                    {chips(all.filter((o) => values.includes(o.value)))}
                  </div>
                )) : chips(all)}
                <Err id={errId} text={err} />
              </div>
            )
          }
        }
      })}
    </div>
  )
}
