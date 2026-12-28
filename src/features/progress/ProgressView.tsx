import { useRef, useState } from 'react'
import { CheckCircle, Plus, ShareNetwork } from '@phosphor-icons/react'
import { Block } from '@/components/kit/Block'
import { PageHead } from '@/components/kit/PageHead'
import type { RoundAction } from '@/components/kit/RoundButton'
import { RowGroup } from '@/components/kit/RowGroup'
import { Sheet } from '@/components/shared/Sheet'
import { useAuth } from '@/features/auth/AuthProvider'
import { useHealthProfile } from '@/features/health/health-api'
import { JourneySheet } from '@/features/journey/JourneySheet'
import { MeasureLine } from './MeasureLine'
import { MeasurementForm } from './MeasurementForm'
import { signed } from './goal'
import { PARAMS, shortDay, useMeasurements, type Measurement, type ParamKey } from './progress-api'
import { btn } from '@/components/shared/styles'
import { calm } from '@/lib/motion'

function series(rows: Measurement[]) {
  return PARAMS.map((p) => ({
    ...p,
    points: rows.flatMap((r) => (r[p.key] == null ? [] : [{ date: r.measured_on, value: Number(r[p.key]) }])),
  }))
}

/** A member's progress: the picked measurement as a line over time (weight first, with what is left to the goal), every
 *  measurement as a row that picks it (the rows never move), then its readings. The add button sits under the graph. `head` draws
 *  the page title. */
function Body({ memberId, canAdd, self, rows, goal, head, actions }: { memberId: string; canAdd: boolean; self: boolean; rows: Measurement[]; goal: number | null; head?: string; actions?: RoundAction[] }) {
  const [pick, setPick] = useState<ParamKey>('weight_kg')
  const [adding, setAdding] = useState(false)
  const have = series(rows).filter((s) => s.points.length > 0)
  const s = have.find((h) => h.key === pick) ?? have[0]
  const open = () => setAdding(true)
  const graph = useRef<HTMLDivElement>(null)
  // The graph sits above the list, so on a phone it is brought back into view.
  const show = (key: ParamKey) => { setPick(key); graph.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }) }

  return (
    <>
      {head && <PageHead title={head} actions={actions} />}
      <div className="@container flex flex-col gap-2">
        {s ? (
          // Beside each other where there is room: the picked measurement and its readings, then the list.
          <div className={`flex flex-col gap-2 [&>*]:min-w-0 ${have.length > 1 ? '@3xl:grid @3xl:grid-cols-2 @3xl:grid-rows-[auto_1fr] @3xl:items-start @3xl:gap-x-4' : ''}`}>
            {/* The height is reserved, so a measurement with no line or a longer note never moves the list. */}
            <div className="flex flex-col gap-2 @3xl:col-start-1 @3xl:row-start-1">
            <div ref={graph} className={`scroll-mt-[calc(var(--title-h,0px)+1rem)] ${have.length > 1 ? 'min-h-[24.5rem]' : ''}`}><MeasureLine label={s.label} unit={s.unit} points={s.points} goal={s.key === 'weight_kg' ? goal : null} /></div>
            {canAdd && <button type="button" aria-haspopup="dialog" onClick={open} className={btn('primary', 'cta', 'w-full')}><Plus size={20} weight="bold" aria-hidden="true" />Add measurements</button>}
            </div>
            {have.length > 1 && (
              <RowGroup title="Measurements" className="@3xl:col-start-2 @3xl:row-span-2 @3xl:row-start-1">
                {have.map((h) => {
                  const last = h.points[h.points.length - 1].value
                  const picked = h.key === s.key
                  return (
                    <li key={h.key} className={`kit-tone-ink kit-card rounded-[var(--radius-md)] ${picked ? 'ring-2 ring-inset ring-accent' : ''}`}>
                      <button type="button" aria-pressed={picked} onClick={() => show(h.key)} className="kit-row flex min-h-[4.5rem] w-full items-center gap-3 rounded-[inherit] px-4 text-left">
                        <CheckCircle size={24} weight="fill" aria-hidden="true" className={`shrink-0 text-accent ${picked ? '' : 'invisible'}`} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-base font-bold leading-6">{h.label}</span>
                          {h.points.length > 1 && <span className="kit-note block text-base leading-6">{signed(last - h.points[0].value, h.unit)}</span>}
                        </span>
                        <span className="dot-num shrink-0 text-[2.25rem]">{last}<span className="unit">{h.unit}</span></span>
                      </button>
                    </li>
                  )
                })}
              </RowGroup>
            )}
            <RowGroup title="Readings" count={s.points.length} className="@3xl:col-start-1 @3xl:row-start-2">
              <li className="kit-tone-ink kit-card rounded-[var(--radius-md)] px-4 py-2">
                <ul className="max-h-72 overflow-y-auto">
                  {[...s.points].reverse().map((p, i) => (
                    <li key={i} className="flex min-h-12 items-center justify-between gap-3 text-base"><span>{shortDay(p.date)}</span><span className="font-bold tabular-nums">{p.value} {s.unit}</span></li>
                  ))}
                </ul>
              </li>
            </RowGroup>
          </div>
        ) : (
          <Block tone="orange" size="wide" label="No measurements yet" note={canAdd ? undefined : 'Your trainer adds them.'}
            action={canAdd ? { label: 'Add measurements', Icon: Plus, onClick: open } : undefined} />
        )}
      </div>
      {canAdd && (
        <Sheet open={adding} onClose={() => setAdding(false)} title="Add measurements">
          <MeasurementForm memberId={memberId} self={self} rows={rows} onDone={() => setAdding(false)} />
        </Sheet>
      )}
    </>
  )
}

export function ProgressView({ memberId, canAdd, self, head, actions }: { memberId: string; canAdd: boolean; self: boolean; head?: string; /** Buttons beside the title. */ actions?: RoundAction[] }) {
  const query = useMeasurements(memberId)
  // The goal weight lives on the health profile. Without it (none, or not readable) the block is a plain one.
  const health = useHealthProfile(memberId)
  if (query.isPending || health.isLoading) {
    return (
      <>
        {head && <PageHead title={head} />}
        <Block tone="orange" size="wide" label="Body weight" loading />
      </>
    )
  }
  if (query.isLoadingError) {
    return (
      <>
        {head && <PageHead title={head} />}
        <div role="alert" className="kit-tone-ink kit-card flex flex-col items-start gap-3 rounded-[var(--radius-lg)] p-4">
          <p className="text-base font-semibold">Couldn’t load. Try again.</p>
          <button type="button" onClick={() => query.refetch()} className={btn('secondary', 'lg')}>Try again</button>
        </div>
      </>
    )
  }
  return <Body memberId={memberId} canAdd={canAdd} self={self} head={head} actions={actions} rows={query.data} goal={health.data?.target_weight_kg ? Number(health.data.target_weight_kg) : null} />
}

export default function MemberProgressPage() {
  const uid = useAuth().session?.user.id
  const [sharing, setSharing] = useState(false)
  return (
    <div>
      {uid && <ProgressView memberId={uid} canAdd self head="Progress" actions={[{ label: 'Share your journey', Icon: ShareNetwork, onClick: () => setSharing(true) }]} />}
      <JourneySheet open={sharing} onClose={() => setSharing(false)} />
    </div>
  )
}
