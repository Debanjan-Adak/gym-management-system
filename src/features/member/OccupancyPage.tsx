import { ArrowClockwise } from '@phosphor-icons/react'
import { PageHead } from '@/components/kit'
import { useWide } from '@/lib/useWide'
import { ArrivalVoteCard } from './ArrivalVoteCard'
import { ComingHours } from './ComingHours'
import { OccupancyCard, TrainersHere, useReloadOccupancy } from './OccupancyCard'

/** Is it a good time to go: how full it is, your own time and who can help, then the hours still to come. */
export default function OccupancyPage() {
  const { busy, reload } = useReloadOccupancy()
  const wide = useWide()
  const refresh = { label: 'Refresh', Icon: ArrowClockwise, onClick: reload, busy }
  return (
    <>
      <PageHead title="In the gym" actions={wide ? [] : [refresh]} />
      <div className="grid gap-[var(--tile-gap)] lg:grid-cols-2">
        <div className="grid min-w-0 grid-cols-2 gap-[var(--tile-gap)]">
          <div className="col-span-2 [&>*]:h-full [&>*]:[--fig-cap:5rem]">{/* On a PC the title has no room at its right, so the button sits in the card's corner. */}<OccupancyCard action={wide ? refresh : undefined} /></div>
          <ArrivalVoteCard />
          <TrainersHere />
        </div>
        <div className="min-w-0 [&>*]:h-full"><ComingHours noTotal /></div>
      </div>
    </>
  )
}
