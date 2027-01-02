import { CaretDown, CaretUp, CaretUpDown } from '@phosphor-icons/react'

/** A sortable column header: the name and an arrow for the direction. */
export function SortHead({ label, sorted, onClick, right }: { label: string; sorted: false | 'asc' | 'desc'; onClick: (e: unknown) => void; right?: boolean }) {
  const Icon = sorted === 'asc' ? CaretUp : sorted === 'desc' ? CaretDown : CaretUpDown
  return (
    <button type="button" onClick={onClick} data-tip={sorted ? 'Change the order' : `Sort by ${label}`} className={`group -mx-1 inline-flex items-center gap-1 rounded-md px-1 font-bold hover:text-muted-foreground ${right ? 'flex-row-reverse' : ''}`}>
      {label}
      <Icon size={14} aria-hidden="true" className={sorted ? '' : 'opacity-50 group-hover:opacity-100'} />
    </button>
  )
}
