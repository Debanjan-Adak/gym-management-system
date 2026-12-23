import { Plus } from '@phosphor-icons/react'
import { btn } from './styles'

/** A main tab's own add action on a phone: a full-width button under the title, because the bell and the person's picture hold
 *  the title row. A PC keeps the + in the title row. */
export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={btn('primary', 'cta', 'mb-4 w-full')}>
      <Plus size={24} weight="bold" aria-hidden="true" />{label}
    </button>
  )
}
