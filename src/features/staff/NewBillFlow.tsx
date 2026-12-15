import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { Eye } from '@phosphor-icons/react'
import { Avatar, CompactRow, ListCard, RowTag, rowActionPrimary } from '@/components/shared/ListCard'
import { SearchField } from '@/components/shared/SearchField'
import { Sheet } from '@/components/shared/Sheet'
import { shortDate } from '@/lib/short'
import { supabase } from '@/lib/supabase/client'
import { sendBill } from './bill-share'
import { fetchBill } from './billing-api'
import { useMemberDirectory } from './members-api'
import { BillPreview } from './BillPreview'
import { InvoiceForm, type BillDraft } from './InvoiceForm'

type Hit = {
  user_id: string; full_name: string; phone: string; sub_plan: string; sub_end: string; sub_status: string
}

function useMemberHits(q: string) {
  const text = q.trim()
  return useQuery({
    queryKey: ['staff', 'member-search', text],
    enabled: text.length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_member_search', { p_query: text })
      if (error) throw error
      return data as Hit[]
    },
  })
}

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
  const hits = useMemberHits(q)

  const pick = (h: Hit) => { setPicked(h); setRenewing(!!h.sub_plan) }
  // Opened from a member's own page: that member is already chosen.
  const directory = useMemberDirectory()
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
          {q.trim().length < 2 ? (
            <p className="text-sm text-muted-foreground">Type two letters of a name or phone number.</p>
          ) : hits.isPending ? (
            <p className="text-sm text-muted-foreground">Searching…</p>
          ) : (hits.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No member matches that.</p>
          ) : (
            <ListCard>
              {(hits.data ?? []).map((h) => (
                <CompactRow
                  key={h.user_id}
                  avatar={<Avatar name={h.full_name} />}
                  title={h.full_name}
                  tag={h.sub_plan ? <RowTag tone={STATUS_TONE[h.sub_status] ?? 'neutral'}>{STATUS_LABEL[h.sub_status] ?? h.sub_status}</RowTag> : <RowTag tone="neutral">No plan yet</RowTag>}
                  meta={[h.phone, h.sub_plan ? `${h.sub_plan} · ends ${shortDate(h.sub_end)}` : null].filter(Boolean).join(' · ')}
                  action={<button type="button" onClick={() => pick(h)} aria-label={`Bill ${h.full_name}`} className={rowActionPrimary}>Bill</button>}
                />
              ))}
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
