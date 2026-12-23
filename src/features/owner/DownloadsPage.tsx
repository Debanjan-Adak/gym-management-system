import { useState } from 'react'
import { ChatCircle, CurrencyInr, DownloadSimple, Fingerprint, SignIn, UsersThree, Wallet, type Icon } from '@phosphor-icons/react'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { DateRangeInput } from '@/components/shared/DateInput'
import { Spinner } from '@/components/ui/spinner'
import { downloadCsv } from '@/lib/csv'
import { formatDateTime, formatDuration } from '@/lib/format'
import { toast } from '@/lib/toast'
import { useMemberDirectory } from '../staff/members-api'
import { useDirectory } from './api'
import { fetchTaps, fetchVisits } from './attendance-api'
import { useExpenseList, usePaymentsInRange } from './finance-api'
import { addDays, istParts, todayIst } from './ist'

type Cells = Parameters<typeof downloadCsv>[1]

/** Every list that can be saved as a file, in one place: pick the dates, tap the list. Lists on a PC keep their own button. */
export default function DownloadsPage() {
  const today = todayIst()
  const [range, setRange] = useState({ from: addDays(today, -29), to: today })
  const [busy, setBusy] = useState<string | null>(null)
  const people = useDirectory()
  const members = useMemberDirectory()
  // Loaded only when asked for.
  const payments = usePaymentsInRange(range, false)
  const expenses = useExpenseList(range, false)
  const { from, to } = range

  const names = async () => {
    const map = people.data ?? (await people.refetch({ throwOnError: true })).data
    return (id: string) => map?.get(id)?.full_name ?? map?.get(id)?.email ?? ''
  }
  const lists: { title: string; Icon: Icon; file: string; rows: () => Promise<Cells> }[] = [
    { title: 'Visits', Icon: SignIn, file: `visits-${from}-to-${to}`, rows: async () => {
      const [name, rows] = await Promise.all([names(), fetchVisits(from, to)])
      return [['Name', 'Check in', 'Check out', 'Duration', 'Status'], ...rows.map((s) => [
        name(s.member_user_id), formatDateTime(s.check_in), s.check_out ? formatDateTime(s.check_out) : '', s.check_out ? formatDuration(s.check_in, s.check_out) : '',
        s.status === 'MANUALLY_CLOSED' ? 'Auto-closed' : s.check_out ? 'Finished' : 'Inside now',
      ])]
    } },
    { title: 'Payments', Icon: CurrencyInr, file: `payments-${from}-to-${to}`, rows: async () => {
      const [name, { data = [] }] = await Promise.all([names(), payments.refetch({ throwOnError: true })])
      return [['Date', 'Member', 'Amount (INR)', 'Method', 'Status', 'Reference'], ...data.map((p) => [
        istParts(p.paid_at ?? p.created_at).date, name(p.member_user_id), p.amount, p.payment_method, p.status, p.provider_reference,
      ])]
    } },
    { title: 'Expenses', Icon: Wallet, file: `expenses-${from}-to-${to}`, rows: async () => {
      const { data = [] } = await expenses.refetch({ throwOnError: true })
      return [['Date', 'What', 'Equipment', 'Amount (INR)', 'Note'], ...data.map((e) => [e.incurred_on, e.category, e.equipment_name ?? '', e.amount, e.note ?? ''])]
    } },
    { title: 'Fingerprint taps', Icon: Fingerprint, file: `fingerprint-log-${from}-to-${to}`, rows: async () => [
      ['Time', 'Name', 'Fingerprint ID', 'Type', 'Result', 'Device'],
      ...(await fetchTaps(from, to)).map((e) => [
        formatDateTime(e.device_timestamp), e.member_name ?? e.member_email ?? '', e.device_member_identifier, e.event_type === 'ENTRY' ? 'In' : 'Out',
        e.processing_status === 'PROCESSED' ? 'Recorded' : e.processing_status === 'REJECTED' ? 'Rejected' : 'Received', e.device_name,
      ]),
    ] },
  ]
  const memberList = { title: 'Members', file: `members-${today}`, rows: async (): Promise<Cells> => {
    const data = members.data ?? (await members.refetch({ throwOnError: true })).data ?? []
    return [['Name', 'Phone', 'Email', 'Plan', 'Ends', 'Status'], ...data.map((m) => [m.full_name, m.phone, m.email, m.sub_plan, m.sub_end?.slice(0, 10), m.member_class])]
  } }

  const save = async (l: { title: string; file: string; rows: () => Promise<Cells> }) => {
    if (busy) return
    setBusy(l.title)
    try {
      const rows = await l.rows()
      if (rows.length < 2) toast({ tone: 'info', title: `No ${l.title.toLowerCase()} to download` })
      else {
        downloadCsv(`${l.file}.csv`, rows)
        toast({ tone: 'done', title: `Downloaded ${rows.length - 1} ${rows.length === 2 ? 'row' : 'rows'}` })
      }
    } catch {
      toast({ tone: 'bad', title: 'Couldn’t download. Try again.' })
    }
    setBusy(null)
  }
  const end = (title: string) => (
    <span className="grid size-11 place-items-center">{busy === title ? <Spinner /> : <DownloadSimple size={24} weight="bold" aria-hidden="true" />}</span>
  )

  return (
    <div>
      <PageHead title="Downloads" />
      <div className="odl-field lg:max-w-md">
        <span className="odl-name">Dates</span>
        <DateRangeInput label="Dates" className="odl-input" from={from} to={to} max={today} onChange={setRange} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2 lg:items-start">
      <RowGroup title="In these dates">
        {lists.map((l) => <Row key={l.title} title={l.title} icon={l.Icon} onClick={() => void save(l)} menu={end(l.title)} />)}
      </RowGroup>
      <RowGroup title="Everything">
        <Row title={memberList.title} icon={UsersThree} onClick={() => void save(memberList)} menu={end(memberList.title)} />
        <Row title="Chat records" icon={ChatCircle} to="/owner/chat-logs" />
      </RowGroup>
      </div>
    </div>
  )
}
