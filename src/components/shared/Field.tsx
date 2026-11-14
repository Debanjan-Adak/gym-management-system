import type { InputHTMLAttributes } from 'react'

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }

export function Field({ label, error, id, ...rest }: Props) {
  const fieldId = id ?? rest.name
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={fieldId} className="text-sm text-muted-foreground">{label}</label>
      <input
        id={fieldId}
        aria-invalid={!!error}
        aria-describedby={error ? `${fieldId}-err` : undefined}
        className="h-12 rounded-md border border-[var(--border-strong)] bg-background px-3 text-base text-foreground placeholder:text-[var(--text-faint)]"
        {...rest}
      />
      {error && <p id={`${fieldId}-err`} role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
    </div>
  )
}

export const primaryBtn =
  'h-12 rounded-full bg-accent px-6 text-base font-semibold text-accent-foreground disabled:opacity-50'
