import { useState } from 'react'
import { CaretDown, Check } from '@phosphor-icons/react'
import { useSearchParams } from 'react-router'
import { PageHead } from '@/components/kit'
import { Sheet } from '@/components/shared/Sheet'
import { ControlsSlot } from './ReportControls'
import { CustomReport } from './CustomReport'
import { MovementReport } from './MovementReport'
import { OverviewReport } from './OverviewReport'
import { AdmissionsReport, CollectionReport, DailyReport, RetentionReport, RevenueReport } from './StandardReports'

type Report = 'overview' | 'daily' | 'collection' | 'revenue' | 'retention' | 'admissions' | 'movement' | 'custom'

const GROUPS: { title: string; items: { id: Report; label: string }[] }[] = [
  { title: 'At a glance', items: [{ id: 'overview', label: 'Overview' }, { id: 'daily', label: 'Daily' }] },
  { title: 'Money', items: [{ id: 'collection', label: 'Collection' }, { id: 'revenue', label: 'Revenue' }] },
  { title: 'Members', items: [{ id: 'retention', label: 'Retention' }, { id: 'admissions', label: 'Admissions' }, { id: 'movement', label: 'Joined and left' }] },
  { title: 'Your own', items: [{ id: 'custom', label: 'Custom' }] },
]
const ALL = GROUPS.flatMap((g) => g.items)

export default function ReportsPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('report') as Report | null
  const report: Report = raw && ALL.some((t) => t.id === raw) ? raw : 'overview'
  const [choosing, setChoosing] = useState(false)
  // Changing report clears the other report's range and filters.
  const pick = (r: Report) => { setParams({ report: r }, { replace: true }); setChoosing(false) }
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const label = ALL.find((t) => t.id === report)!.label
  return (
    <>
      <PageHead title="Reports" avatar={
        <button type="button" onClick={() => setChoosing(true)} aria-label={`Report: ${label}`} className="kit-press flex min-h-12 items-center gap-2 rounded-full bg-accent px-4 text-base font-extrabold text-accent-foreground">
          {label}<CaretDown size={16} weight="bold" aria-hidden="true" />
        </button>
      } />
      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Choose a report">
        <div className="flex flex-col gap-6">
          {GROUPS.map((g) => (
            <section key={g.title} aria-label={g.title}>
              <h3 className="mb-2 text-base font-extrabold">{g.title}</h3>
              <ul className="grid grid-cols-2 gap-2">
                {g.items.map((t) => (
                  <li key={t.id}>
                    <button type="button" aria-pressed={t.id === report} onClick={() => pick(t.id)}
                      className={`flex min-h-12 w-full items-center justify-between gap-2 rounded-full px-4 text-base font-bold ${t.id === report ? 'bg-accent text-accent-foreground' : 'bg-secondary'}`}>
                      {t.label}{t.id === report && <Check size={16} weight="bold" aria-hidden="true" />}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Sheet>
      {/* The chosen report's own controls (day, period, months). Empty takes no room. */}
      <div ref={setSlot} className="mb-4 flex flex-wrap items-center gap-3 empty:hidden [&>*]:mb-0" />
      <ControlsSlot.Provider value={slot}>
      {report === 'overview' && <OverviewReport />}
      {report === 'daily' && <DailyReport />}
      {report === 'collection' && <CollectionReport />}
      {report === 'revenue' && <RevenueReport />}
      {report === 'retention' && <RetentionReport />}
      {report === 'admissions' && <AdmissionsReport />}
      {report === 'movement' && <MovementReport />}
      {report === 'custom' && <CustomReport />}
      </ControlsSlot.Provider>
    </>
  )
}
