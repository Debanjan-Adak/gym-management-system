import { useId } from 'react'
import type { InputHTMLAttributes, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { WarningCircle } from '@phosphor-icons/react'
import { DateInput } from './DateInput'
import { Select } from './Select'

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; ref?: Ref<HTMLInputElement> }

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
  return (
    <div className="odl-field">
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
          <input id={fieldId} aria-invalid={!!error} aria-describedby={error ? `${fieldId}-err` : undefined} className="odl-input" ref={ref} {...rest} />
        )}
      </label>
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

// The reference's buttons: the one main action is a tall, bold, full-width pill on phones (h-14); on PC it keeps its own width.
export const primaryBtn =
  'inline-flex h-14 items-center justify-center gap-2 rounded-full bg-accent px-6 text-base font-bold text-accent-foreground transition-transform duration-150 active:scale-[0.97] motion-reduce:active:scale-100 disabled:opacity-50 max-lg:w-full lg:h-12 lg:w-fit lg:font-semibold'

/** Leaving or deleting: the reference's Logout, red words on a soft red fill, full width, with its icon. */
export const dangerBtn =
  'inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[color-mix(in_oklab,var(--danger)_14%,transparent)] px-6 text-base font-bold text-[var(--danger)] transition-[background-color,transform] duration-150 active:scale-[0.97] motion-reduce:active:scale-100 hover:bg-[color-mix(in_oklab,var(--danger)_24%,transparent)] lg:h-12 lg:w-fit lg:font-semibold'

/** A quiet action in words, in the accent colour: the reference's "Change", "+ Add discount" and "View all". */
export const textAction = 'inline-flex min-h-11 items-center rounded-full px-3 text-sm font-bold text-accent hover:bg-accent/10'

export function TextAreaField({ label, error, id, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string }) {
  const fieldId = id ?? rest.name
  return (
    <div className="odl-field">
      <label htmlFor={fieldId} className="odl-lab">
        <span className="odl-name">{label}</span>
        <textarea id={fieldId} rows={4} aria-invalid={!!error} className="odl-input" {...rest} />
      </label>
      <FieldError error={error} />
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
        <Select id={fieldId} aria-invalid={!!error} className="odl-input w-full" {...rest}>{children}</Select>
      </div>
      <FieldError error={error} />
    </div>
  )
}

export function CheckField({ label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="flex min-h-12 items-center gap-3 text-sm">
      <input type="checkbox" className="size-6 shrink-0 accent-[var(--accent)]" {...rest} />
      <span>{label}</span>
    </label>
  )
}
