import { Hourglass } from '@phosphor-icons/react'
import { RowTag } from './ListCard'

/** "Coming soon" for features that are not built yet: the same yellow status pill used for Pending and Due, with an icon. */
export function UnderConstruction({ label = 'Coming soon' }: { label?: string }) {
  return (
    <RowTag tone="warn">
      <span className="inline-flex items-center gap-1"><Hourglass size={12} weight="bold" aria-hidden="true" />{label}</span>
    </RowTag>
  )
}
