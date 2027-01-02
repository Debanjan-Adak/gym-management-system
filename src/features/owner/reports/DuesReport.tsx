import { HourglassMedium } from '@phosphor-icons/react'
import type { UseQueryResult } from '@tanstack/react-query'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Block, PageHead, Row, RowGroup, SplitBar } from '@/components/kit'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { DataPagination, DataToolbar } from '@/components/shared/DataTable'
import { Avatar } from '@/components/shared/ListCard'
import { CsvIconAction } from '@/components/shared/ListToolbar'
import { QueryList } from '@/components/shared/QueryState'
import { TableSkeleton } from '@/components/shared/Skeleton'
import { SortHead } from '@/components/shared/SortHead'
import { tagCls, type Tone } from '@/components/shared/styles'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { plainContact } from '@/features/reception/contactPlain'
import { KIND_LABEL, useDues, useRenewalsDue } from '@/features/staff/billing-api'
import { useGymName } from '@/features/staff/comms/useGymName'
import { dueText, planText } from '@/features/staff/comms/wa-text'
import { openNewBill } from '@/features/staff/windows'
import { downloadCsv } from '@/lib/csv'
import { formatDate, formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { useWide } from '@/lib/useWide'
import { localPhone } from '@/lib/contact'
import { CELL, HEAD_ROW, TABLE_CARD } from '../table-parts'
import { inView, lateText, leftText, matches, sortRows, type SortKey, type View } from './dues-list'

const VIEWS: { value: View; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'LATE', label: 'Late' }, { value: 'MEMBERSHIP', label: 'Plans' }, { value: 'PERSONAL_TRAINING', label: 'PT' }, { value: 'RENEWALS', label: 'Renewals' },
]
const TITLE: Record<View, string> = { all: 'Unpaid bills', LATE: 'Late bills', MEMBERSHIP: 'Unpaid plan bills', PERSONAL_TRAINING: 'Unpaid PT bills', RENEWALS: 'Ending in 15 days' }

/** A bill to collect, or a plan to renew, in the same shape so both read as one list. */
type Line = {
  id: string; name: string; phone: string | null; what: string; bill: string; date: string; state: string; tone: Tone; left: number
  /** The reminder already written for WhatsApp. */
  text: string
  open: () => void; openLabel: string
}

/** Who owes money and whose plan ends soon, laid out like Bills. A row opens its bill, or a new bill for a renewal; WhatsApp sits
 *  beside it with the reminder written. Shared by owner and front desk. */
export default function DuesPage() {
  const navigate = useNavigate()
  const area = useLocation().pathname.startsWith('/reception') ? '/reception' : '/owner'
  const wide = useWide()
  const gym = useGymName()
  const dues = useDues(null)
  const renewals = useRenewalsDue(15)
  const [view, setView] = useState<View>('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'date', desc: false })
  const [page, setPage] = useState({ index: 0, size: 10 })
  const [hidden, setHidden] = useState<string[]>([])

  const renewing = view === 'RENEWALS'
  const query: UseQueryResult<unknown[]> = renewing ? renewals : dues
  const owing = dues.data ?? []
  const lines: Line[] = renewing
    ? (renewals.data ?? []).map((r) => ({
        id: r.member_user_id + r.end_date, name: r.member_name || 'Member', phone: r.member_phone, what: r.plan_name, bill: r.renewal_invoice_number ?? 'Not made',
        date: r.end_date, state: leftText(r.days_left), tone: r.days_left <= 0 ? 'bad' : 'warn', left: 0,
        text: planText(r.member_name, r.plan_name, r.days_left, gym), open: () => openNewBill(r.member_user_id), openLabel: `Renew the plan of ${r.member_name || 'this member'}`,
      }))
    : owing.filter((r) => inView(r, view)).map((r) => ({
        id: r.invoice_id, name: r.member_name || 'Member', phone: r.member_phone, what: r.kinds.map((k) => KIND_LABEL[k] ?? k).join(', '), bill: r.invoice_number,
        date: r.due_on, state: lateText(r), tone: r.days_overdue > 0 ? 'bad' : 'warn', left: Number(r.balance),
        text: dueText(r.member_name, Number(r.balance), r.invoice_number, formatDate(`${r.due_on}T00:00:00+05:30`), gym),
        open: () => void navigate(`${area}/bills?bill=${r.invoice_id}`), openLabel: `Open bill ${r.invoice_number} for ${r.member_name || 'this member'}`,
      }))
  const found = sortRows(lines.filter((l) => matches(q, [l.name, l.phone, l.what, l.bill, l.state, formatINR(l.left), String(l.left)])), sort.key, sort.desc)
  const last = Math.max(0, Math.ceil(found.length / page.size) - 1)
  const index = Math.min(page.index, last)
  const shown = found.slice(index * page.size, (index + 1) * page.size)

  const first = () => setPage((p) => ({ ...p, index: 0 }))
  const pick = (v: View) => { setView(v); first() }
  const head = (key: SortKey, label: string, right?: boolean) => (
    <SortHead label={label} right={right} sorted={sort.key === key && (sort.desc ? 'desc' : 'asc')} onClick={() => setSort((s) => ({ key, desc: s.key === key && !s.desc }))} />
  )
  const ariaSort = (key: SortKey) => (sort.key !== key ? 'none' : sort.desc ? 'descending' : 'ascending')
  const cols = ([['phone', 'Phone'], ['what', renewing ? 'Plan' : 'For'], ['date', renewing ? 'Ends' : 'Pay by'], ['state', 'State']] as const)
  const on = (id: string) => !hidden.includes(id)

  const owed = owing.reduce((s, r) => s + Number(r.balance), 0)
  const partly = owing.reduce((s, r) => s + Number(r.amount_paid), 0)
  const people = new Set(owing.map((r) => r.member_user_id)).size
  const from = dues.isLoadingError ? 'Couldn’t load' : people ? `From ${people} ${people === 1 ? 'member' : 'members'}` : 'Nobody owes'
  const count = (v: View) => (v === 'RENEWALS' ? renewals.data?.length : dues.data?.filter((r) => inView(r, v)).length)
  const empty = q ? 'Nobody matches that search' : renewing ? 'No renewals due' : 'Nothing due'
  const remind = (l: Line) => <span className={plainContact} onClick={(e) => e.stopPropagation()}><ContactIcons phone={l.phone} name={l.name} text={l.text} only="whatsapp" /></span>
  const exportCsv = () => downloadCsv(renewing ? 'renewals-due.csv' : 'dues.csv', [
    ['Member', 'Phone', renewing ? 'Plan' : 'For', renewing ? 'Renewal bill' : 'Bill', renewing ? 'Ends on' : 'Pay by', 'State', ...(renewing ? [] : ['Left to pay'])],
    ...found.map((l) => [l.name, l.phone, l.what, l.bill, l.date, l.state, ...(renewing ? [] : [l.left])]),
  ])

  return (
    <>
      <PageHead title="Dues" />
      <div className={wide ? 'mb-4 grid' : 'mb-4 grid grid-cols-2 gap-[var(--tile-gap)]'}>
        {wide ? (
          <Block owed size="wide" label="To collect" figure={dues.data ? formatINR(owed) : '–'} loading={dues.isPending} note={from}
            visual={partly > 0 ? <SplitBar label="Unpaid bills" total={owed + partly} segments={[{ label: 'Paid so far', value: partly, text: formatINR(partly) }]} /> : undefined} />
        ) : (
          <>
            <Block owed label="To collect" figure={dues.data ? formatINR(owed) : '–'} loading={dues.isPending} note={people ? from.slice(5) : from} onOpen={() => pick('all')} />
            <Block tone="yellow" icon={HourglassMedium} label="Renewals" figure={renewals.data ? String(renewals.data.length) : '–'} loading={renewals.isPending} note="Within 15 days" onOpen={() => pick('RENEWALS')} />
          </>
        )}
      </div>

      <DataToolbar
        search={q}
        onSearch={(v) => { setQ(v); first() }}
        placeholder="Search dues"
        status={{ value: view, onChange: (v) => pick(v as View), options: VIEWS.map((v) => ({ ...v, count: count(v.value) })) }}
        columns={cols.map(([id, label]) => ({ id, label, visible: on(id), onToggle: (v) => setHidden((h) => (v ? h.filter((x) => x !== id) : [...h, id])) }))}
        action={wide && found.length > 0 && <CsvIconAction onClick={exportCsv} />}
      />

      <QueryList skeleton={wide ? <TableSkeleton toolbar={false} cols={6} /> : <RowGroup title={TITLE[view]} loading skeletonRows={5} />} query={query} emptyTitle={empty}>
        {() => (
          <>
            {wide ? (
              <div className={TABLE_CARD}>
                <Table>
                  <caption className="sr-only">{TITLE[view]}</caption>
                  <TableHeader>
                    <TableRow className={`${HEAD_ROW} hover:bg-transparent`}>
                      <TableHead aria-sort={ariaSort('name')} className="h-11 whitespace-nowrap">{head('name', 'Member')}</TableHead>
                      {on('phone') && <TableHead className="h-11 whitespace-nowrap max-xl:hidden">Phone</TableHead>}
                      {on('what') && <TableHead className="h-11 whitespace-nowrap max-xl:hidden">{renewing ? 'Plan' : 'For'}</TableHead>}
                      {on('date') && <TableHead aria-sort={ariaSort('date')} className="h-11 whitespace-nowrap">{head('date', renewing ? 'Ends' : 'Pay by')}</TableHead>}
                      {on('state') && <TableHead className="h-11 whitespace-nowrap">State</TableHead>}
                      {!renewing && <TableHead aria-sort={ariaSort('left')} className="h-11 whitespace-nowrap"><div className="flex justify-end">{head('left', 'To pay', true)}</div></TableHead>}
                      <TableHead className="h-11 whitespace-nowrap"><span className="sr-only">Remind</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.map((l) => (
                      <TableRow key={l.id} onClick={l.open} className="group/row cursor-pointer">
                        <TableCell className={`${CELL} max-xl:w-full max-xl:max-w-0`}>
                          <button type="button" aria-label={l.openLabel} className="flex min-h-11 w-full min-w-0 items-center gap-3 text-left"><Avatar name={l.name} /><span className="min-w-0 max-w-64"><span className="block truncate font-bold">{l.name}</span>{on('what') && <span className="block truncate text-base text-muted-foreground xl:hidden">{l.what}</span>}</span></button>
                        </TableCell>
                        {on('phone') && <TableCell className={`${CELL} max-xl:hidden`}>{l.phone ? <span className="tabular-nums">{localPhone(l.phone)}</span> : <span className="text-muted-foreground">Not saved</span>}</TableCell>}
                        {on('what') && <TableCell className={`${CELL} max-xl:hidden`}>{l.what}</TableCell>}
                        {on('date') && <TableCell className={CELL}><span className="block whitespace-nowrap tabular-nums">{shortDate(l.date)}</span><span className="block whitespace-nowrap font-mono text-base text-muted-foreground">{l.bill}</span></TableCell>}
                        {on('state') && <TableCell className={CELL}><span className={tagCls(l.tone)}>{l.state}</span></TableCell>}
                        {!renewing && <TableCell className={`${CELL} w-28`}><span className="block text-right text-lg font-extrabold tabular-nums text-destructive">{formatINR(l.left)}</span></TableCell>}
                        <TableCell className={`${CELL} w-16`}><span className="flex justify-end">{remind(l)}</span></TableCell>
                      </TableRow>
                    ))}
                    {found.length === 0 && <TableRow><TableCell colSpan={7} className="h-24 text-center text-base text-muted-foreground">{empty}</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <RowGroup title={TITLE[view]} count={found.length} empty={empty}>
                {shown.map((l) => (
                  <Row key={l.id} avatar={<Avatar name={l.name} />} title={l.name} onClick={l.open} menu={remind(l)}
                    line={renewing ? `${l.state} · ${l.what}` : <><span className="text-destructive">{formatINR(l.left)}</span> · {l.state}</>} />
                ))}
              </RowGroup>
            )}
            <DataPagination page={index} pageSize={page.size} total={found.length} onPage={(p) => setPage((s) => ({ ...s, index: p }))} onPageSize={(size) => setPage({ index: 0, size })} />
          </>
        )}
      </QueryList>
    </>
  )
}
