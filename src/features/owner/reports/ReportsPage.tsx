import { lazy, Suspense, useState, type ComponentType } from 'react'
import { ControlsSlot } from './ReportControls'
import { useSearchParams } from 'react-router'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { CustomReport } from './CustomReport'
import { OverviewReport } from './OverviewReport'
import { AdmissionsReport, CollectionReport, DailyReport, RetentionReport, RevenueReport } from './StandardReports'

// The Dues report is built separately. If ./DuesReport.tsx exists it gets a tab; if not, the tab is left out.
const duesModule = import.meta.glob<{ default?: ComponentType; DuesReport?: ComponentType }>('./DuesReport.tsx')
const duesLoader = duesModule['./DuesReport.tsx']
const DuesReport = duesLoader
  ? lazy(() => duesLoader().then((m) => ({ default: (m.DuesReport ?? m.default) as ComponentType })))
  : null

type Report = 'overview' | 'daily' | 'collection' | 'revenue' | 'retention' | 'admissions' | 'dues' | 'custom'

const TABS: { id: Report; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'daily', label: 'Daily' },
  { id: 'collection', label: 'Collection' },
  { id: 'revenue', label: 'Revenue' },
  { id: 'retention', label: 'Retention' },
  { id: 'admissions', label: 'Admissions' },
  ...(DuesReport ? [{ id: 'dues' as const, label: 'Dues' }] : []),
  { id: 'custom', label: 'Custom' },
]

export default function ReportsPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('report') as Report | null
  const report: Report = raw && TABS.some((t) => t.id === raw) ? raw : 'overview'
  // Changing report clears the other report's range and filters.
  const pick = (r: Report) => setParams({ report: r }, { replace: true })
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Reports</h1>
      {/* Report tabs, then that report's own controls on the same row (they wrap under it when there is no room). */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="max-w-full overflow-x-auto">
          <FilterTabs label="Report" value={report} onChange={pick} tabs={TABS} />
        </div>
        <div ref={setSlot} className="ml-auto flex flex-wrap items-center justify-end gap-3 [&>*]:mb-0" />
      </div>
      <ControlsSlot.Provider value={slot}>
      {report === 'overview' && <OverviewReport />}
      {report === 'daily' && <DailyReport />}
      {report === 'collection' && <CollectionReport />}
      {report === 'revenue' && <RevenueReport />}
      {report === 'retention' && <RetentionReport />}
      {report === 'admissions' && <AdmissionsReport />}
      {report === 'dues' && DuesReport && (
        <Suspense fallback={<div aria-busy="true" aria-label="Loading" className="skeleton h-40 rounded-[var(--radius-lg)]" />}>
          <DuesReport />
        </Suspense>
      )}
      {report === 'custom' && <CustomReport />}
      </ControlsSlot.Provider>
    </>
  )
}
