import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { Eye } from '@phosphor-icons/react'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, CompactRow, ListCard, RowTag, rowActionPrimary } from '@/components/shared/ListCard'
import { SearchField } from '@/components/shared/SearchField'
import { Sheet } from '@/components/shared/Sheet'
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
  const [preview, setPreview] = useState(false)

  const pick = (h: Hit) => { setPicked(h); setRenewing(!!h.sub_plan) }
  // Opened from a member's own page: that member is already chosen.
  const directory = useMemberDirectory()
  const [tab, setTab] = useState<TabId>('all')
  const text = q.trim().toLowerCase()
  const shown = (directory.data ?? []).filter((m) => inTab(m, tab) && (!text || `${m.full_name ?? ''} ${m.phone ?? ''} ${m.email ?? ''}`.toLowerCase().includes(text)))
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
          <SearchField value={q} onChange={setQ} label="Search member" placeholder="Search member by name or phone" className="mb-3" />
          <div className="mb-3 overflow-x-auto">
            <FilterTabs label="Show members" value={tab} onChange={setTab} tabs={TABS.map((t) => ({ id: t.id, label: t.label, count: (directory.data ?? []).filter((m) => inTab(m, t.id)).length }))} />
          </div>
          {directory.isPending ? (
            <p className="text-sm text-muted-foreground">Loading members…</p>
          ) : (
            <ListCard empty={shown.length === 0 ? 'No member matches that' : undefined}>
              {shown.map((m) => {
                const left = daysLeft(m)
                return (
                  <CompactRow
                    key={m.user_id}
                    avatar={<Avatar name={m.full_name} />}
                    title={m.full_name ?? m.email ?? 'Member'}
                    tag={<RowTag tone={m.member_class === 'ACTIVE' ? (left !== null && left <= 15 ? 'warn' : 'good') : m.member_class === 'INACTIVE' ? 'neutral' : 'bad'}>{m.member_class === 'ACTIVE' && left !== null && left <= 15 ? (left <= 0 ? 'Ends today' : `Ends in ${left}d`) : classLabel(m)}</RowTag>}
                    meta={[m.phone, m.sub_plan ? `${m.sub_plan} · ends ${shortDate(m.sub_end)}` : 'No plan yet'].filter(Boolean).join(' · ')}
                    action={<button type="button" onClick={() => pick(toHit(m))} aria-label={`Bill ${m.full_name ?? 'member'}`} className={rowActionPrimary}>Bill</button>}
                  />
                )
              })}
            </ListCard>
          )}
        </>
      ) : (
        <div className="flex max-w-3xl flex-col gap-3">
          <div className="flex items-center gap-3 rounded-[var(--radius-lg)] border bg-card p-4">
            <Avatar name={picked.full_name} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{picked.full_name}</p>
              <p className="truncate text-sm text-muted-foreground">
                {[picked.phone, picked.sub_plan ? `${picked.sub_plan} · ends ${shortDate(picked.sub_end)}` : 'no plan yet'].filter(Boolean).join(' · ')}
              </p>
            </div>
            {picked.sub_plan && <RowTag tone={STATUS_TONE[picked.sub_status] ?? 'neutral'}>{STATUS_LABEL[picked.sub_status] ?? picked.sub_status}</RowTag>}
            <button type="button" onClick={() => setPreview(true)} aria-label="Preview the bill" className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold hover:bg-foreground/10"><Eye size={18} weight="bold" aria-hidden="true" />Preview</button>
            {!memberId && <button type="button" onClick={() => setPicked(null)} className="shrink-0 text-sm font-medium underline-offset-4 hover:underline">Change</button>}
          </div>

          <fieldset className="flex flex-wrap gap-x-6 gap-y-2 px-1">
            <legend className="sr-only">Who is this bill for</legend>
            {([[false, 'New member'], [true, 'Previous active member']] as const).map(([val, label]) => (
              <label key={label} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={renewing === val} onChange={() => setRenewing(val)} className="size-5 accent-[var(--accent)]" />
                {label}
              </label>
            ))}
          </fieldset>

          <InvoiceForm
            key={picked.user_id}
            memberId={picked.user_id}
            owner={owner}
            renewing={renewing}
            onDone={onClose}
            onSaveAndSend={async (id) => { await sendBill(await fetchBill(id)) }}
            onDraft={setDraft}
          />
          <Sheet open={preview} onClose={() => setPreview(false)} title="Bill preview" size="lg">
            <BillPreview draft={draft} memberName={picked.full_name} memberPhone={picked.phone} renewing={renewing} />
          </Sheet>
        </div>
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
      <h1 className="mb-4 text-4xl font-black">New bill</h1>
      <NewBillFlow owner={owner} onClose={() => navigate(back)} memberId={memberId} />
    </>
  )
}
