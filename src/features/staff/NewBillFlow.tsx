import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { SelectField } from '@/components/shared/Field'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { Avatar, Pager, RowTag, usePaged } from '@/components/shared/ListCard'
import { btn } from '@/components/shared/styles'
import { SearchField } from '@/components/shared/SearchField'
import { PreviewLayout } from '@/components/shared/PreviewLayout'
import { shortDate } from '@/lib/short'
import { sendBill } from './bill-share'
import { fetchBill } from './billing-api'
import { classLabel, useMemberDirectory, type DirectoryRow } from './members-api'
import { BillPreview } from './BillPreview'
import { InvoiceForm, type BillDraft } from './InvoiceForm'

type Hit = {
  user_id: string; full_name: string; phone: string; sub_plan: string; sub_end: string; sub_status: string
}

type TabId = 'all' | 'active' | 'ending' | 'expired' | 'inactive'
const TABS: { id: TabId; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'active', label: 'Active' }, { id: 'ending', label: 'Ending soon' }, { id: 'expired', label: 'Expired' }, { id: 'inactive', label: 'Inactive' },
]
const daysLeft = (m: DirectoryRow) => {
  if (!m.sub_end) return null
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  return Math.round((Date.parse(m.sub_end.slice(0, 10)) - Date.parse(today)) / 86_400_000)
}
const inTab = (m: DirectoryRow, t: TabId) =>
  t === 'all' ? true
  : t === 'ending' ? m.member_class === 'ACTIVE' && (daysLeft(m) ?? 99) >= 0 && (daysLeft(m) ?? 99) <= 15
  : m.member_class === t.toUpperCase()
const toHit = (m: DirectoryRow): Hit => ({ user_id: m.user_id, full_name: m.full_name ?? m.email ?? 'Member', phone: m.phone ?? '', sub_plan: m.sub_plan ?? '', sub_end: m.sub_end ?? '', sub_status: m.sub_status ?? '' })

const STATUS_TONE: Record<string, 'good' | 'warn' | 'bad' | 'neutral'> = { ACTIVE: 'good', FROZEN: 'warn', EXPIRED: 'bad' }
const STATUS_LABEL: Record<string, string> = { ACTIVE: 'Active', FROZEN: 'Frozen', EXPIRED: 'Expired', CANCELLED: 'Cancelled' }

/** Bill a member, on the Bills page itself: search, see where their plan stands, say whether this is a new member or a
 *  renewal, make the bill and send it. Shared by owner and front desk. */
export function NewBillFlow({ owner, onClose, memberId }: { owner: boolean; onClose: () => void; memberId?: string }) {
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<Hit | null>(null)
  const [renewing, setRenewing] = useState(true)
  const [draft, setDraft] = useState<BillDraft | null>(null)

  const pick = (h: Hit) => { setPicked(h); setRenewing(!!h.sub_plan) }
  // Opened from a member's own page: that member is already chosen.
  const directory = useMemberDirectory()
  const [tab, setTab] = useState<TabId>('all')
  const text = q.trim().toLowerCase()
  const shown = (directory.data ?? []).filter((m) => inTab(m, tab) && (!text || `${m.full_name ?? ''} ${m.phone ?? ''} ${m.email ?? ''}`.toLowerCase().includes(text)))
  const paged = usePaged(shown)
  useEffect(() => {
    if (!memberId || picked) return
    const m = directory.data?.find((x) => x.user_id === memberId)
    if (m) pick({ user_id: m.user_id, full_name: m.full_name ?? m.email ?? 'Member', phone: m.phone ?? '', sub_plan: m.sub_plan ?? '', sub_end: m.sub_end ?? '', sub_status: m.sub_status ?? '' })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberId, directory.data])

  return (
    <div>
      {!picked ? (
        <>
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end">
            <SearchField value={q} onChange={setQ} label="Search member" placeholder="Search member by name or phone" className="min-w-0 lg:w-80" />
            <SelectField label="Status" value={tab} onChange={(e) => setTab(e.target.value as TabId)}>
              {TABS.map((t) => <option key={t.id} value={t.id}>{t.label} ({(directory.data ?? []).filter((m) => inTab(m, t.id)).length})</option>)}
            </SelectField>
          </div>
          <RowGroup title="Pick a member" count={shown.length} loading={directory.isPending} skeletonRows={5} empty="No member matches that" className="[&>ul]:lg:grid [&>ul]:lg:grid-cols-2 [&>ul]:xl:grid-cols-3">
            {paged.rows.map((m) => {
              const left = daysLeft(m)
              const ending = m.member_class === 'ACTIVE' && left !== null && left <= 15
              return (
                <Row
                  key={m.user_id}
                  avatar={<Avatar name={m.full_name} />}
                  title={m.full_name ?? m.email ?? 'Member'}
                  line={m.sub_plan ? `${m.sub_plan} · ${shortDate(m.sub_end)}` : 'No plan yet'}
                  status={{ label: ending ? (left <= 0 ? 'Ends today' : `Ends in ${left}d`) : classLabel(m), tone: m.member_class === 'ACTIVE' ? (ending ? 'warn' : 'good') : m.member_class === 'INACTIVE' ? 'neutral' : 'bad' }}
                  onClick={() => pick(toHit(m))}
                />
              )
            })}
          </RowGroup>
          <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
        </>
      ) : (
        <PreviewLayout label="Preview of the bill" preview={<BillPreview draft={draft} memberName={picked.full_name} memberPhone={picked.phone} renewing={renewing} />}>
          <div className="kit-tone-ink kit-card flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)] p-4">
            <Avatar name={picked.full_name} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{picked.full_name}</p>
              <p className="truncate text-sm text-muted-foreground">
                {[picked.phone, picked.sub_plan ? `${picked.sub_plan} · ends ${shortDate(picked.sub_end)}` : 'no plan yet'].filter(Boolean).join(' · ')}
              </p>
            </div>
            {picked.sub_plan && <RowTag tone={STATUS_TONE[picked.sub_status] ?? 'neutral'}>{STATUS_LABEL[picked.sub_status] ?? picked.sub_status}</RowTag>}
            {!memberId && <button type="button" onClick={() => setPicked(null)} className={btn('secondary', 'sm')}>Change</button>}
          </div>

          <div className="self-start">
            <FilterTabs label="Who is this bill for" value={renewing ? 'renew' : 'new'} onChange={(v) => setRenewing(v === 'renew')} tabs={[{ id: 'new', label: 'New member' }, { id: 'renew', label: 'Previous active member' }]} />
          </div>

          <InvoiceForm
            key={picked.user_id}
            memberId={picked.user_id}
            owner={owner}
            renewing={renewing}
            onDone={onClose}
            onSaveAndSend={async (id) => { await sendBill(await fetchBill(id)) }}
            onDraft={setDraft}
          />
        </PreviewLayout>
      )}
    </div>
  )
}

/** Where New bill lives: its own page under the Bills area of whoever is signed in. A member's page passes `member` so they are already chosen. */
export function newBillPath(pathname: string, memberId?: string) {
  const base = pathname.startsWith('/reception') ? '/reception' : '/owner'
  return `${base}/bills/new${memberId ? `?member=${memberId}` : ''}`
}

/** New bill, a page of its own. The preview is the only thing that opens over it. */
export default function NewBillPage() {
  const { pathname } = useLocation()
  const owner = !pathname.startsWith('/reception')
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const memberId = params.get('member') ?? undefined
  const back = memberId ? `${owner ? '/owner' : '/reception'}/members/${memberId}` : `${owner ? '/owner' : '/reception'}/bills`
  return (
    <>
      <PageHead title="New bill" />
      <NewBillFlow owner={owner} onClose={() => navigate(back, { replace: true })} memberId={memberId} />
    </>
  )
}
