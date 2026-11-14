import { MembershipCard } from './MembershipCard'

export default function DashboardPage() {
  return (
    <>
      <h1 className="sr-only">Home</h1>
      <div className="grid grid-cols-2 gap-[var(--tile-gap)]">
        <div className="col-span-2">
          <MembershipCard />
        </div>
      </div>
    </>
  )
}
