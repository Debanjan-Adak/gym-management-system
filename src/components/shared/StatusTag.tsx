import { RowTag } from './ListCard'

/** A member's state as the one coloured pill used in every table and list: green Active, yellow Ending soon (15 days or
 *  fewer), red Expired or Blocked, blue Frozen, grey Inactive. "In gym" is green too. */
export function MemberStatusTag({ label, left, inside = false }: { label: string; left?: number | null; inside?: boolean }) {
  if (inside) return <RowTag tone="good">In gym</RowTag>
  if (label === 'Active') {
    if (left != null && left >= 0 && left <= 15) return <RowTag tone="warn">{left === 0 ? 'Ends today' : `Ending in ${left}d`}</RowTag>
    return <RowTag tone="good">Active</RowTag>
  }
  if (label === 'Expired' || label === 'Blocked') return <RowTag tone="bad">{label}</RowTag>
  if (label === 'Frozen') return <RowTag tone="info">Frozen</RowTag>
  return <RowTag tone="neutral">{label}</RowTag>
}

/** A bill's state as a pill: yellow Due (or what is still left on a part payment), green Paid, grey Void. */
export function BillStateTag({ status, label }: { status: string; label: string }) {
  return <RowTag tone={status === 'PAID' ? 'good' : status === 'DUE' ? 'warn' : 'neutral'}>{label}</RowTag>
}

/** The frame every data table sits in: one rounded panel; every row inside it is its own soft rounded bar. */
export const TABLE_FRAME = 'overflow-hidden rounded-[var(--radius-lg)] bg-[var(--surface)] p-2'

/** The pill colour for a status word, so a status filter looks like the pills in the rows: green for good (Active, Paid,
 *  Inside), yellow for soon or waiting (Ending soon, Due, Pending, Open), red for gone or failed (Expired, Blocked, Failed),
 *  blue for Frozen, grey for everything else (All, Inactive, Void, Closed). */
export function toneOf(label: string): 'good' | 'warn' | 'bad' | 'info' | 'neutral' {
  const l = label.toLowerCase()
  if (/^(active|paid|inside|recorded|success|present|working)/.test(l)) return 'good'
  if (/^(ending|ends|due|pending|open|late|auto-closed|refused|repair)/.test(l)) return 'warn'
  if (/^(expired|blocked|failed|rejected|absent)/.test(l)) return 'bad'
  if (/^frozen/.test(l)) return 'info'
  return 'neutral'
}

/** What a staff member does, in the role's own colour: lilac for trainers, blue for the front desk. Several roles come as "Trainer, Receptionist". */
export function RoleTags({ roles }: { roles: string }) {
  return (
    <span className="flex flex-wrap gap-1">
      {roles.split(', ').filter(Boolean).map((r) => (
        <span key={r} className={`kit-card ${r === 'Trainer' ? 'kit-tone-lilac' : 'kit-tone-blue'} inline-flex h-7 items-center whitespace-nowrap rounded-full px-3 text-sm font-bold`}>{r}</span>
      ))}
    </span>
  )
}
