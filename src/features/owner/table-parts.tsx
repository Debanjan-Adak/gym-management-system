import { Checkbox } from '@/components/ui/checkbox'

/** Plain rows with a hairline between them, in place of the table's default soft bars. */
export const CELL = 'rounded-none first:rounded-none last:rounded-none border-b border-foreground/10 bg-transparent py-3 group-hover/row:bg-foreground/[0.05]'
/** The header row: one quiet rounded band. */
export const HEAD_ROW = 'bg-foreground/[0.06] [&>th:first-child]:rounded-l-[var(--radius-md)] [&>th:last-child]:rounded-r-[var(--radius-md)]'
/** The card a table sits in. */
export const TABLE_CARD = 'kit-tone-ink kit-card overflow-hidden rounded-[var(--radius-lg)] p-2'

/** A tick box with a 44px target. */
export function Tick({ checked, mixed, onChange, label }: { checked: boolean; mixed?: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="grid size-11 cursor-pointer place-items-center">
      <Checkbox checked={checked} indeterminate={mixed} onCheckedChange={onChange} aria-label={label} className="size-5 border-[var(--border-strong)]" />
    </label>
  )
}
