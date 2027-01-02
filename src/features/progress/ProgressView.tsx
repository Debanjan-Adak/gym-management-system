import { useRef, useState } from 'react'
import { ArrowLeft, Plus, ShareNetwork } from '@phosphor-icons/react'
import { Block } from '@/components/kit/Block'
import { PageHead } from '@/components/kit/PageHead'
import type { RoundAction } from '@/components/kit/RoundButton'
import { RowGroup } from '@/components/kit/RowGroup'
import { Window } from '@/components/shared/Window'
import { useAuth } from '@/features/auth/AuthProvider'
import { useHealthProfile } from '@/features/health/health-api'
import { JourneySheet } from '@/features/journey/JourneySheet'
import { CombinedLines } from './CombinedLines'
import { MeasureLine } from './MeasureLine'
import { MeasurementForm } from './MeasurementForm'
import { PARAMS, shortDay, useMeasurements, type Measurement, type ParamKey } from './progress-api'
import { btn } from '@/components/shared/styles'
import { calm } from '@/lib/motion'
import { touchFirst } from '@/lib/focusField'
import { useWide } from '@/lib/useWide'

function series(rows: Measurement[]) {
  return PARAMS.map((p) => ({
    ...p,
    points: rows.flatMap((r) => (r[p.key] == null ? [] : [{ date: r.measured_on, value: Number(r[p.key]) }])),
  }))
}

/** A member's progress: every measurement together on one graph, or the one picked from its key as a line in its own unit
 *  (weight with what is left to the goal) with its readings. The add button sits under the graph. `head` draws the page
 *  title. */
function Body({ memberId, canAdd, self, rows, goal, head, actions }: { memberId: string; canAdd: boolean; self: boolean; rows: Measurement[]; goal: number | null; head?: string; actions?: RoundAction[] }) {
  const [pick, setPick] = useState<ParamKey | null>(null)
  const [adding, setAdding] = useState(false)
  const have = series(rows).filter((s) => s.points.length > 0)
  // With one measurement there is nothing to compare it with.
  const s = have.length === 1 ? have[0] : have.find((h) => h.key === pick)
  const open = () => setAdding(true)
  const graph = useRef<HTMLDivElement>(null)
  // The key sits under the graph, so on a phone the graph is brought back into view.
  const show = (key: ParamKey | null) => { setPick(key); graph.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }) }
  const wide = useWide()
  // On a phone the page's buttons are in its title row. A PC, and a client's page, name them beside the graph.
  const inTitle = !!head && !wide
  const extras = actions ?? []
  const buttons = !inTitle && (canAdd || extras.length > 0) && (
    <div className="flex flex-col gap-2">
      {canAdd && <button type="button" aria-haspopup="dialog" onClick={open} className={btn('primary', 'cta', 'w-full')}><Plus size={20} weight="bold" aria-hidden="true" />Add measurements</button>}
      {extras.map((a) => <button key={a.label} type="button" onClick={a.onClick} className={btn('secondary', 'cta', 'w-full')}><a.Icon size={20} weight="bold" aria-hidden="true" />{a.label}</button>)}
    </div>
  )

  return (
    <>
      {head && <PageHead title={head} actions={inTitle ? [...extras, ...(canAdd && have.length > 0 ? [{ label: 'Add measurements', Icon: Plus, onClick: open }] : [])] : []} />}
      <div className="@container flex flex-col gap-2">
        {have.length === 0 ? (
          <Block tone="orange" size="wide" label="No measurements yet" note={canAdd ? undefined : 'Your trainer adds them.'}
            action={canAdd ? { label: 'Add measurements', Icon: Plus, onClick: open } : undefined} />
        ) : (
          <div ref={graph} className="scroll-mt-[calc(var(--title-h,0px)+1rem)]">
            {s ? (
              // Beside each other where there is room: the measurement, then its readings.
              <div className="grid items-start gap-[var(--tile-gap)] [&>*]:min-w-0 @3xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
                <div className="flex flex-col gap-2">
                  {have.length > 1 && <button type="button" autoFocus={!touchFirst()} onClick={() => show(null)} className={btn('secondary', 'lg', 'self-start')}><ArrowLeft size={20} weight="bold" aria-hidden="true" />All measurements</button>}
                  <div className="kit-tone-ink kit-card rounded-[var(--radius-lg)] px-4 py-2">
                    <MeasureLine label={s.label} unit={s.unit} points={s.points} goal={s.key === 'weight_kg' ? goal : null} />
                  </div>
                </div>
                <div className="flex flex-col gap-[var(--tile-gap)]">
                  <RowGroup className="kit-panel" title="Readings" count={s.points.length}>
                    <li>
                      <ul className="max-h-72 overflow-y-auto">
                        {[...s.points].reverse().map((p, i) => (
                          <li key={i} className="flex min-h-12 items-center justify-between gap-3 px-4 text-base"><span>{shortDay(p.date)}</span><span className="font-bold tabular-nums">{p.value} {s.unit}</span></li>
                        ))}
                      </ul>
                    </li>
                  </RowGroup>
                  {buttons}
                </div>
              </div>
            ) : (
              <CombinedLines series={have} goal={goal} onPick={show}>{buttons}</CombinedLines>
            )}
          </div>
        )}
      </div>
      {canAdd && (
        <Window open={adding} onClose={() => setAdding(false)} title="Add measurements">
          <MeasurementForm memberId={memberId} self={self} rows={rows} onDone={() => setAdding(false)} />
        </Window>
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
        <Block tone="blue" size="wide" label="Body weight" loading />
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
