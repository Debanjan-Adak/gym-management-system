import { Medal, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Digits } from '@/components/shared/Figure'
import { NoValue } from '@/components/shared/NoValue'
import { btn } from '@/components/shared/styles'
import { AddRecords } from './AddRecords'
import { todayIST } from './dates'
import { useMyPrs } from './pr-api'

/** Records on Home, built like the food card: how many this month, and a button that logs more without leaving the page. */
export function RecordCard() {
  const prs = useMyPrs()
  const [adding, setAdding] = useState(false)
  const month = todayIST().slice(0, 7)
  const count = (prs.data ?? []).flatMap((g) => g.prs).filter((p) => p.achieved_on.startsWith(month)).length
  return (
    <section aria-label="Records" className="kit-tone-ink kit-card kit-enter relative flex items-center justify-between gap-2 rounded-[var(--radius-lg)] p-4">
      <Link to="/member/records" aria-label="Records" className="kit-cover" />
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-lg font-black leading-6"><Medal size={28} weight="fill" className="shrink-0" aria-hidden="true" />Records</p>
        <p className="mt-2 whitespace-nowrap text-base text-muted-foreground">
          <b className="text-2xl font-black text-foreground">{prs.isSuccess ? <Digits text={String(count)} /> : <NoValue />}</b> this month
        </p>
        {prs.isError && <p role="alert" className="text-base">Couldn’t load</p>}
      </div>
      <button type="button" onClick={() => setAdding(true)} aria-haspopup="dialog" aria-label="Add a record" className={btn('primary', 'lg', 'relative z-10 shrink-0 max-[430px]:size-12 max-[430px]:!px-0')}><Plus size={24} weight="bold" aria-hidden="true" /><span className="max-[430px]:hidden">Add a record</span></button>
      <AddRecords open={adding} onClose={() => setAdding(false)} />
    </section>
  )
}
