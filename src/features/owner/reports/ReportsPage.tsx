import { lazy, Suspense, type ComponentType } from 'react'
import { useSearchParams } from 'react-router'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { CustomReport } from './CustomReport'
import { AdmissionsReport, CollectionReport, DailyReport, RetentionReport, RevenueReport } from './StandardReports'

// The Dues report is built separately. If ./DuesReport.tsx exists it gets a tab; if not, the tab is left out.
const duesModule = import.meta.glob<{ default?: ComponentType; DuesReport?: ComponentType }>('./DuesReport.tsx')
const duesLoader = duesModule['./DuesReport.tsx']
const DuesReport = duesLoader
  ? lazy(() => duesLoader().then((m) => ({ default: (m.DuesReport ?? m.default) as ComponentType })))
  : null

type Report = 'daily' | 'collection' | 'revenue' | 'retention' | 'admissions' | 'dues' | 'custom'

const TABS: { id: Report; label: string }[] = [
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
  const report: Report = raw && TABS.some((t) => t.id === raw) ? raw : 'daily'
  // Changing report clears the other report's range and filters.
  const pick = (r: Report) => setParams({ report: r }, { replace: true })
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Reports</h1>
      <div className="mb-4 overflow-x-auto">
        <FilterTabs label="Report" value={report} onChange={pick} tabs={TABS} />
      </div>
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
    </>
  )
}
