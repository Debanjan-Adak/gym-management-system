import { Medal, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { AddRecords } from './AddRecords'

/** The long orange tile on Home: a new record without leaving the page. */
export function AddRecordTile() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className="kit-tone-orange kit-card kit-press kit-enter flex min-h-16 w-full items-center gap-2 rounded-[var(--radius-lg)] px-4 text-left">
        <Medal size={28} weight="fill" aria-hidden="true" className="shrink-0" />
        <span className="min-w-0 flex-1 text-lg font-black leading-6">Add a record</span>
        <Plus size={24} weight="bold" aria-hidden="true" className="shrink-0" />
      </button>
      <AddRecords open={open} onClose={() => setOpen(false)} />
    </>
  )
}
