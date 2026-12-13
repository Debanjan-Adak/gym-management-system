import { Copy } from '@phosphor-icons/react'
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { primaryBtn, SelectField } from '@/components/shared/Field'
import { CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { AddAction, EmptyAdd } from '@/components/shared/ListToolbar'
import { OpensHere } from '@/components/shared/OpensHere'
import { QueryList } from '@/components/shared/QueryState'
import { appUrl } from '@/lib/app-url'
import { shortDate, shortTime } from '@/lib/short'
import { useRealtimeInvalidate } from '@/lib/supabase/realtime'
import { useCreateInvitation, useInvitations, useRegistrations } from './api'


const EXPIRY = [
  { v: '60', l: '1 hour' },
  { v: '1440', l: '1 day' },
  { v: '10080', l: '7 days' },
]
const STATUS: Record<string, string> = { ACTIVE: 'Waiting', REDEEMED: 'Used', REVOKED: 'Cancelled' }

export default function InvitationsPage() {
  const create = useCreateInvitation()
  const list = useInvitations()
  const [link, setLink] = useState<{ url: string; name: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [params] = useSearchParams()
  // Only the owner may invite a trainer; the front desk and trainers invite members.
  const path = useLocation().pathname
  const canInviteTrainer = path.startsWith('/owner')
  // Owner and front desk review sign-ups; a trainer's invite list has no Approve.
  const base = path.startsWith('/owner') ? '/owner' : path.startsWith('/reception') ? '/reception' : null
  const regs = useRegistrations(!!base)
  const requestFor = new Map((regs.data ?? []).map((r) => [r.invitation_id, r]))
  // A link turns from Waiting to Used when someone sends the form: that new sign-up row refreshes both lists.
  useRealtimeInvalidate({ table: 'registration_requests', queryKey: ['owner', 'invitations'], enabled: !!base })
  useRealtimeInvalidate({ table: 'registration_requests', queryKey: ['owner', 'registrations'], enabled: !!base })
  const [type, setType] = useState<'MEMBER' | 'TRAINER'>(params.get('type') === 'trainer' && canInviteTrainer ? 'TRAINER' : 'MEMBER')
  const [adding, setAdding] = useState(params.get('add') === '1')
  const [minutes, setMinutes] = useState('1440')

  // The person enters their own name and contact on the link; staff only choose member/trainer and how long it lasts.
  const onCreate = () =>
    create.mutate(
      { type, minutes: Number(minutes) },
      {
        onSuccess: (token) => {
          setLink({ url: `${appUrl}/register/${token}`, name: type === 'TRAINER' ? 'a trainer' : 'a member' })
          setCopied(false)
          setAdding(false)
        },
      },
    )

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Invitations</h1>

      {adding && (
      <OpensHere>
      <form onSubmit={(e) => { e.preventDefault(); onCreate() }} className="mb-4 flex flex-col gap-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:flex-row lg:flex-wrap lg:items-end lg:gap-6 lg:p-5 [&>*]:min-w-0" noValidate>
        {canInviteTrainer && (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm text-muted-foreground">Joining as</span>
          <FilterTabs label="Joining as" value={type} onChange={setType} tabs={[{ id: 'MEMBER', label: 'Member' }, { id: 'TRAINER', label: 'Trainer' }]} />
          {type === 'TRAINER' && <p className="text-xs text-muted-foreground">Only the owner can approve a trainer. Their fingerprint is added like a member's.</p>}
        </div>
        )}
        <div className="lg:w-72">
          <SelectField label="Link works for" value={minutes} onChange={(e) => setMinutes(e.target.value)}>
            {EXPIRY.map((e) => (
              <option key={e.v} value={e.v}>{e.l}</option>
            ))}
          </SelectField>
        </div>
        <div className="flex flex-col gap-3 lg:ml-auto lg:flex-row-reverse">
          <button type="submit" disabled={create.isPending} className={`${primaryBtn} lg:px-8`}>{create.isPending ? 'Creating…' : 'Create link'}</button>
          <button type="button" onClick={() => setAdding(false)} className="h-12 rounded-full border px-5 text-sm font-medium hover:bg-foreground/10 lg:px-8">Cancel</button>
        </div>
        {create.isError && <p role="alert" className="text-sm text-[var(--danger)] lg:basis-full">Couldn't create the invitation. Try again.</p>}
      </form>
      </OpensHere>
      )}

      {link && (
        <section role="status" className="mb-4 rounded-[var(--radius-lg)] bg-tile-paper p-5 text-tile-paper-fg">
          <p className="font-semibold">Link for {link.name}</p>
          <p className="mt-1 text-sm">Shown once. They scan the code or open the link and fill in their own details.</p>
          {/* Running on this computer only (no VITE_APP_URL): a phone cannot open a localhost link. Say so instead of
              handing out a QR code that fails. */}
          {/^https?:\/\/(localhost|127\.0\.0\.1)/.test(appUrl) && (
            <p role="alert" className="mt-2 rounded-md bg-black/10 p-2 text-sm font-semibold">
              This link only opens on this computer. Set VITE_APP_URL to the app's real address so phones can open it.
            </p>
          )}
          <div className="mt-3 flex justify-center rounded-md bg-white p-3">
            <QRCodeSVG value={link.url} size={176} />
          </div>
          <p className="mt-3 break-all rounded-md bg-black/10 p-2 font-mono text-xs">{link.url}</p>
          <button
            type="button"
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-black px-5 text-sm font-semibold text-white"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link.url)
                setCopied(true)
              } catch {
                setCopied(false)
              }
            }}
          >
            <Copy size={18} aria-hidden="true" />
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </section>
      )}

      {list.data?.length === 0 && !adding ? (
        <EmptyAdd label="New invitation" hint="No invitations yet." onClick={() => setAdding(true)} />
      ) : (
        <QueryList query={list} emptyTitle="No invitations yet">
          {(rows) => (
            <ListCard title="Recent" actions={!adding && <AddAction label="New invitation" onClick={() => setAdding(true)} />}>
              {rows.map((i) => {
                const req = i.status === 'REDEEMED' ? requestFor.get(i.id) : undefined
                return (
                <CompactRow
                  key={i.id}
                  title={i.intended_name.trim() || (i.registration_type === 'TRAINER' ? 'Trainer invite' : 'Member invite')}
                  tag={<RowTag tone={i.status === 'REDEEMED' ? 'good' : i.status === 'REVOKED' ? 'warn' : 'neutral'}>{STATUS[i.status] ?? i.status}</RowTag>}
                  meta={`${i.registration_type === 'TRAINER' ? 'Trainer · ' : ''}${i.status === 'ACTIVE' ? 'Expires' : 'Expired'} ${shortDate(i.expires_at)}, ${shortTime(i.expires_at)}`}
                  below={base && req?.status === 'PENDING_REVIEW' && !(req.registration_type === 'TRAINER' && base !== '/owner') ? (
                    <Link to={`${base}/registrations/${req.id}`} className="inline-flex h-11 items-center justify-center rounded-full bg-accent px-5 text-sm font-semibold text-accent-foreground lg:w-fit">
                      Approve {req.full_name}
                    </Link>
                  ) : undefined}
                />
                )
              })}
            </ListCard>
          )}
        </QueryList>
      )}
    </>
  )
}
