import { ArrivalVoteCard } from './ArrivalVoteCard'
import { ExpectedArrivalsCard } from './ExpectedArrivalsCard'
import { OccupancyCard } from './OccupancyCard'

export default function OccupancyPage() {
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Busy</h1>
      <div className="grid grid-cols-2 gap-[var(--tile-gap)]">
        <OccupancyCard />
        <ArrivalVoteCard />
        <ExpectedArrivalsCard />
        <section className="col-span-2 rounded-[var(--radius-lg)] border border-dashed p-5">
          <p className="font-semibold">Busy-time history</p>
          <p className="mt-1 text-sm text-muted-foreground">Charts appear once the gym has collected attendance data.</p>
        </section>
      </div>
    </>
  )
}
