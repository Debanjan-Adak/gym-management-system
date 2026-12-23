import { DownloadSimple, Plus } from '@phosphor-icons/react'
import { IconAction } from './ListCard'

/** Download a list as CSV, as a quiet round icon in the list card's header. The label says the rest. PC only: on a phone
 *  downloads live in More. `phone` keeps it on a phone too, for a list the Downloads page does not have. */
export function CsvIconAction({ onClick, phone }: { onClick: () => void; phone?: boolean }) {
  return (
    <span className={phone ? undefined : 'max-lg:hidden'}>
      <IconAction label="Download as CSV (opens in Excel)" onClick={onClick}>
        <DownloadSimple size={20} aria-hidden="true" />
      </IconAction>
    </span>
  )
}

/** Download as CSV with a word, for toolbars that are not a card header (reports, attendance filters). */
export function CsvButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Download as CSV (opens in Excel)"
      title="Download as CSV (opens in Excel)"
      className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors hover:bg-foreground/10"
    >
      <DownloadSimple size={18} aria-hidden="true" />
      CSV
    </button>
  )
}

/** The list's one main action, compact, in the card header next to the title. */
export function AddAction({ label, onClick, disabled, text = 'Add' }: { label: string; onClick: () => void; disabled?: boolean; text?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="ml-1 inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full bg-accent pl-3 pr-4 max-[399px]:pl-0 max-[399px]:pr-0 text-sm font-semibold text-accent-foreground transition-colors hover:brightness-110 disabled:opacity-50"
    >
      <Plus size={18} weight="bold" aria-hidden="true" />
      <span className="max-[399px]:sr-only">{text}</span>
    </button>
  )
}

/** Where the list card would be when the list is empty: one wide dashed button, so the action never disappears. */
export function EmptyAdd({ label, hint, onClick }: { label: string; hint?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full flex-col items-center gap-1 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] px-4 py-8 text-center transition-colors hover:bg-foreground/5"
    >
      <span className="inline-flex items-center gap-2 font-semibold"><Plus size={18} weight="bold" aria-hidden="true" />{label}</span>
      {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
    </button>
  )
}
