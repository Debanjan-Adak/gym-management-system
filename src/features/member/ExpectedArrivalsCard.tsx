import { ArrowClockwise, UsersThree } from '@phosphor-icons/react'
import { Block, DotColumns } from '@/components/kit'
import { useExpectedArrivals } from './api'

const hourFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: true, timeZone: 'Asia/Kolkata' })

/** How many people plan to come in each hour today. A count per hour, never names. */
export function ExpectedArrivalsCard() {
  const { data, isPending, isError, refetch } = useExpectedArrivals()
  const rows = data ?? []
  return (
    <div className="col-span-2 lg:col-start-3 lg:row-span-2 lg:row-start-1 [&>*]:h-full">
      <Block
        size="tall" icon={UsersThree} label="Expected today" loading={isPending}
        figure={isError ? '–' : String(rows.reduce((n, r) => n + r.planned_count, 0))}
        note={isError ? 'Couldn’t load' : rows.length === 0 ? 'None yet' : undefined}
        action={isError ? { label: 'Try again', Icon: ArrowClockwise, onClick: () => void refetch() } : undefined}
        visual={rows.length > 0 ? <DotColumns caption="Planned arrivals by hour" data={rows.map((r) => ({ label: hourFmt.format(new Date(r.hour_start)), value: r.planned_count }))} /> : undefined}
      />
    </div>
  )
}
