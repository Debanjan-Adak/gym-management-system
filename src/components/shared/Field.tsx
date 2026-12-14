import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { Select } from './Select'

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }

export function Field({ label, error, id, ...rest }: Props) {
  const fieldId = id ?? rest.name
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={fieldId} className="text-sm text-muted-foreground">{label}</label>
      <input
        id={fieldId}
        aria-invalid={!!error}
        aria-describedby={error ? `${fieldId}-err` : undefined}
        className="h-12 rounded-md border border-[var(--border-strong)] bg-background px-4 text-base text-foreground transition-[border-color,background-color] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] placeholder:text-[var(--text-faint)] hover:bg-foreground/5 focus:border-foreground"
        {...rest}
      />
      {error && <p id={`${fieldId}-err`} role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
    </div>
  )
}

// PC (lg): as wide as its label, never stretched across a form or card (w-fit also stops a flex column from
// stretching it). Phones keep whatever width the screen gives it.
// Two or three buttons that belong together: side by side at equal width when they all fit, otherwise one under
// another at full width. Never a ragged wrap where one drops below at a different width.
// Capped at 28rem so on PC a pair stays compact instead of spanning a wide form; each button fills its cell.
export const buttonRow = 'grid w-full max-w-md grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-2 [&>*]:!w-full'

export const primaryBtn =
  'h-12 rounded-full bg-accent px-6 text-base font-semibold text-accent-foreground disabled:opacity-50 lg:w-fit'

const controlClass = 'rounded-md border border-[var(--border-strong)] bg-background px-4 text-base text-foreground transition-[border-color,background-color] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-foreground/5 focus:border-foreground'

export function TextAreaField({ label, error, id, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string }) {
  const fieldId = id ?? rest.name
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={fieldId} className="text-sm text-muted-foreground">{label}</label>
      <textarea id={fieldId} rows={4} aria-invalid={!!error} className={`py-3 ${controlClass}`} {...rest} />
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
    </div>
  )
}

export function SelectField({ label, error, id, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string }) {
  const fieldId = id ?? rest.name
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={fieldId} className="text-sm text-muted-foreground">{label}</label>
      <Select id={fieldId} aria-invalid={!!error} className="h-12 w-full px-4 text-base text-foreground" {...rest}>{children}</Select>
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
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
