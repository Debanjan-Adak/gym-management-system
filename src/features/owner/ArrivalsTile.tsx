import { Clock } from '@phosphor-icons/react'
import { useState } from 'react'
import { Block, PillBars } from '@/components/kit'
import { Dropdown } from '@/components/shared/Dropdown'
import { useWide } from '@/lib/useWide'
import { hourBars, hourName, topBar } from './arrivals'
import { useArrivals } from './arrivals-api'
import { addDays, todayIst } from './ist'

const PERIODS = [{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }] as const
type Days = (typeof PERIODS)[number]['value']
const came = (n: number) => `${n} came`

/** When members arrive, hour by hour: the same card as "By month". */
function Card({ from, to, tone, picker, link, hour, onHour, className }: {
  from: string; to: string; tone: 'blue' | 'ink'; picker?: React.ReactNode; link?: string; className?: string
  /** The hour picked for the list under the card. */
  hour?: number | null
  onHour?: (hour: number | null) => void
}) {
  const wide = useWide()
  const q = useArrivals(from, to)
  // A phone has room for a bar every two hours.
  const bars = hourBars(q.data ?? [], 'came', wide ? 1 : 2)
  const top = topBar(bars)
  const picked = hour == null ? -1 : bars.findIndex((b) => b.hour === hour)
  const note = q.isLoadingError ? 'Couldn’t load' : top < 0 ? 'Nobody came' : `Most arrive at ${hourName(bars[top].hour)}`
  return (
    <Block tone={tone} size="tall" icon={Clock} label="Arrivals by hour" picker={picker} to={link} className={className} loading={q.isPending} note={note}
      visual={bars.length > 0 && <PillBars size="lg" caption="Members arriving by hour" format={came} data={bars} highlight={picked < 0 ? top : picked}
        onPick={onHour && ((i) => onHour(i === picked ? null : bars[i].hour))} />} />
  )
}

/** On the Overview: its own period, and the whole card opens the report. */
export function ArrivalsTile({ className }: { className?: string }) {
  const [days, setDays] = useState<Days>('30')
  const today = todayIst()
  return <Card tone="ink" className={className} from={addDays(today, 1 - Number(days))} to={today} link="/owner/reports?report=timing"
    picker={<Dropdown label="Arrivals period" value={days} options={[...PERIODS]} onChange={setDays} align="right" />} />
}

/** On Attendance: follows the page's period, and a bar fills the list under it. */
export function ArrivalsPicker(props: { from: string; to: string; hour: number | null; onHour: (hour: number | null) => void; className?: string }) {
  return <Card tone="blue" {...props} />
}
