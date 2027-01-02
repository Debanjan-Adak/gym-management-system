import { useId, useState } from 'react'
import type { InputHTMLAttributes, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { Eye, EyeSlash, WarningCircle } from '@phosphor-icons/react'
import { DateInput } from './DateInput'
import { Select } from './Select'
import { btn } from './styles'

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; ref?: Ref<HTMLInputElement> }

const isTextType = (t?: string) => !t || ['text', 'search', 'email', 'url', 'tel'].includes(t)

function FieldError({ id, error }: { id?: string; error?: string }) {
  if (!error) return null
  return (
    <p id={id} role="alert" className="odl-error">
      <WarningCircle size={16} aria-hidden="true" />
      <span>{error}</span>
    </p>
  )
}

// Fields follow the OpenDesigner form-fields part (src/styles/odl.css): the name above in full contrast, the box,
// then the error with an icon. The label wraps the control, so tapping the name focuses it.
export function Field({ label, error, id, ref, ...rest }: Props) {
  const auto = useId()
  const fieldId = id ?? rest.name ?? auto
  const secret = rest.type === 'password'
  const [show, setShow] = useState(false)
  return (
    <div className="odl-field">
      {/* The eye sits outside the label, so its name is not read as part of the field's. */}
      <div className={secret ? 'relative' : 'contents'}>
      <label htmlFor={fieldId} className="odl-lab">
        <span className="odl-name">{label}</span>
        {rest.type === 'date' ? (
          <DateInput
            id={fieldId}
            name={rest.name}
            value={rest.value as string | undefined}
            min={rest.min as string | undefined}
            max={rest.max as string | undefined}
            disabled={rest.disabled}
            autoFocus={rest.autoFocus}
            onChange={rest.onChange as never}
            onBlur={rest.onBlur as never}
            ref={ref}
            aria-invalid={!!error}
            aria-describedby={error ? `${fieldId}-err` : undefined}
            className="odl-input"
          />
        ) : (
          <input id={fieldId} aria-invalid={!!error} aria-describedby={error ? `${fieldId}-err` : undefined} className={secret ? 'odl-input !pr-14' : 'odl-input'} ref={ref} dir={isTextType(rest.type) ? 'auto' : undefined} {...rest} {...(secret && show && { type: 'text', autoCapitalize: 'none', spellCheck: false })} />
        )}
      </label>
      {secret && (
        <button type="button" onClick={() => setShow((s) => !s)} disabled={rest.disabled} aria-label={show ? 'Hide password' : 'Show password'} className="absolute bottom-0 right-0 grid size-12 place-items-center rounded-full text-muted-foreground">
          {show ? <EyeSlash key="hide" size={20} className="kit-swap" aria-hidden="true" /> : <Eye key="show" size={20} className="kit-swap" aria-hidden="true" />}
        </button>
      )}
      </div>
      <FieldError id={`${fieldId}-err`} error={error} />
    </div>
  )
}

// PC (lg): as wide as its label, never stretched across a form or card (w-fit also stops a flex column from
// stretching it). Phones keep whatever width the screen gives it.
// Two or three buttons that belong together: side by side at equal width when they all fit, otherwise one under
// another at full width. Never a ragged wrap where one drops below at a different width.
// Capped at 28rem so on PC a pair stays compact instead of spanning a wide form; each button fills its cell.
export const buttonRow = 'sheet-row grid w-full max-w-md grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-2 [&>*]:!w-full'

// Buttons live in ./styles.ts. These names stay for the many call sites: primaryBtn is the one main action (56px full
// width on phones), dangerBtn the leaving or deleting action.
export const primaryBtn = btn('primary', 'cta')
export const dangerBtn = btn('danger', 'cta', 'max-lg:w-full')

/** A quiet action in words, in the accent colour: the reference's "Change", "+ Add discount" and "View all". */
export const textAction = 'inline-flex min-h-11 items-center rounded-full px-3 text-sm font-bold text-accent hover:bg-accent/10'

export function TextAreaField({ label, error, id, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string }) {
  const auto = useId()
  const fieldId = id ?? rest.name ?? auto
  return (
    <div className="odl-field">
      <label htmlFor={fieldId} className="odl-lab">
        <span className="odl-name">{label}</span>
        <textarea id={fieldId} rows={4} dir="auto" aria-invalid={!!error} aria-describedby={error ? `${fieldId}-err` : undefined} className="odl-input" {...rest} />
      </label>
      <FieldError id={`${fieldId}-err`} error={error} />
    </div>
  )
}

export function SelectField({ label, error, id, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string }) {
  const auto = useId()
  const fieldId = id ?? rest.name ?? auto
  return (
    <div className="odl-field">
      <div className="odl-lab">
        <label htmlFor={fieldId} className="odl-name">{label}</label>
        <Select id={fieldId} aria-invalid={!!error} aria-describedby={error ? `${fieldId}-err` : undefined} className="odl-input w-full" {...rest}>{children}</Select>
      </div>
      <FieldError id={`${fieldId}-err`} error={error} />
    </div>
  )
}

export function CheckField({ label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="flex min-h-12 items-center gap-3 text-base">
      <input type="checkbox" className="size-6 shrink-0 accent-[var(--accent)]" {...rest} />
      <span>{label}</span>
    </label>
  )
}
