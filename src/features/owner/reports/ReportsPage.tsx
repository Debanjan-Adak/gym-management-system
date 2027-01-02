import { useState } from 'react'
import { useWide } from '@/lib/useWide'
import { useSearchParams } from 'react-router'
import { PageHead } from '@/components/kit'
import { CalendarButton } from '@/components/shared/CalendarButton'
import { useDayParam } from '../use-day'
import { Dropdown, type Option } from '@/components/shared/Dropdown'
import { ControlsSlot } from './ReportControls'
import { CustomReport } from './CustomReport'
import { MovementReport } from './MovementReport'
import { OverviewReport } from './OverviewReport'
import { TimingReport } from './TimingReport'
import { AdmissionsReport, CollectionReport, DailyReport, RetentionReport, RevenueReport } from './StandardReports'

type Report = 'overview' | 'daily' | 'collection' | 'revenue' | 'retention' | 'admissions' | 'movement' | 'timing' | 'custom'

const OPTIONS: Option<Report>[] = [
  { value: 'overview', label: 'Overview', group: 'At a glance' }, { value: 'daily', label: 'Daily', group: 'At a glance' },
  { value: 'collection', label: 'Collection', group: 'Money' }, { value: 'revenue', label: 'Revenue', group: 'Money' },
  { value: 'retention', label: 'Retention', group: 'Members' }, { value: 'admissions', label: 'Admissions', group: 'Members' }, { value: 'movement', label: 'Joined and left', group: 'Members' }, { value: 'timing', label: 'Come and go times', group: 'Members' },
  { value: 'custom', label: 'Custom', group: 'Your own' },
]

export default function ReportsPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('report') as Report | null
  const report: Report = raw && OPTIONS.some((t) => t.value === raw) ? raw : 'overview'
  // Changing report clears the other report's range and filters.
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const day = useDayParam()
  const wide = useWide()
  // The chosen report's own controls (day, period, months): left of the report's name on a PC. Empty takes no room.
  const controls = <div ref={setSlot} className="flex flex-wrap items-center gap-3 empty:hidden max-lg:mb-4 lg:justify-end [&>*]:mb-0" />
  return (
    <>
      <PageHead title="Reports" calendar={report === 'daily' ? <CalendarButton label="Pick another day" value={day.date} max={day.today} onPick={day.setDate} /> : undefined} tabs={wide ? controls : undefined} avatar={
        <div className="kit-press flex h-12 items-center rounded-full bg-accent px-3 text-accent-foreground">
          <Dropdown label="Report" align="right" value={report} options={OPTIONS} onChange={(r) => setParams({ report: r }, { replace: true })} />
        </div>
      } />
      {!wide && controls}
      <ControlsSlot.Provider value={slot}>
      {report === 'overview' && <OverviewReport />}
      {report === 'daily' && <DailyReport />}
      {report === 'collection' && <CollectionReport />}
      {report === 'revenue' && <RevenueReport />}
      {report === 'retention' && <RetentionReport />}
      {report === 'admissions' && <AdmissionsReport />}
      {report === 'movement' && <MovementReport />}
      {report === 'timing' && <TimingReport />}
      {report === 'custom' && <CustomReport />}
      </ControlsSlot.Provider>
    </>
  )
}
