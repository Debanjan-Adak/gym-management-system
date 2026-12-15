import { useExpectedArrivals } from '../member/api'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useGymSettings } from './api'
import { ComingToday } from '../reception/ComingToday'
import { TABLE_FRAME } from '@/components/shared/StatusTag'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

const hourFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: true, timeZone: 'Asia/Kolkata' })

/** Approximate crowding by hour, from members who said they plan to come today. */
export function ForecastPanel() {
  const arrivals = useExpectedArrivals()
  const settings = useGymSettings()
  const capacity = settings.data?.max_capacity ?? null

  if (arrivals.isPending) return <SkeletonCard className="h-32 rounded-[var(--radius-lg)]" />
  if (arrivals.isError) return <p role="alert" className="text-sm">Couldn't load the forecast</p>

  const rows = arrivals.data
  const total = rows.reduce((s, r) => s + r.planned_count, 0)
  const peak = rows.reduce<(typeof rows)[number] | null>((best, r) => (!best || r.planned_count > best.planned_count ? r : best), null)
  const pct = (n: number) => (capacity ? Math.round((n / capacity) * 100) : null)

  return (
    <>
      <p className="mb-3 text-sm text-muted-foreground">
        <b className="text-foreground">{total}</b> planning to come today · busiest hour <b className="text-foreground">{peak ? hourFmt.format(new Date(peak.hour_start)) : '–'}</b> · capacity <b className="text-foreground">{capacity ?? '–'}</b>
      </p>
      <div className="mb-4"><ComingToday base="/owner" /></div>
      {rows.length > 0 && (
        <div className={TABLE_FRAME}>
          <Table>
            <caption className="sr-only">Planned arrivals by hour</caption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Hour</TableHead>
                <TableHead className="text-right">Planned</TableHead>
                <TableHead>{capacity ? 'Of capacity' : ''}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const p = pct(r.planned_count)
                return (
                  <TableRow key={r.hour_start}>
                    <TableCell className="font-semibold">{hourFmt.format(new Date(r.hour_start))}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{r.planned_count}</TableCell>
                    <TableCell className="w-1/2">
                      {p !== null && (
                        <span className="flex items-center gap-3">
                          <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-secondary" role="presentation"><span className="block h-full rounded-full bg-[var(--success)]" style={{ width: `${Math.min(100, p)}%` }} /></span>
                          <span className="w-10 text-right text-sm font-semibold tabular-nums">{p}%</span>
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  )
}
