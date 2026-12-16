import { Check, Copy } from '@phosphor-icons/react'
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { primaryBtn, SelectField } from '@/components/shared/Field'
import { CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { AddAction, EmptyAdd } from '@/components/shared/ListToolbar'
import { Sheet } from '@/components/shared/Sheet'
import { QueryList } from '@/components/shared/QueryState'
import { appUrl } from '@/lib/app-url'
import { APP_ICON, gymLogoUrl, useGymProfile } from '@/features/public/api'
import { shortDate, shortTime } from '@/lib/short'
import { useRealtimeInvalidate } from '@/lib/supabase/realtime'
import { useCreateInvitation, useInvitations } from './api'
import { Spinner } from '@/components/ui/spinner'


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
  const gym = useGymProfile()
  const [params] = useSearchParams()
  // Only the owner may invite a trainer; the front desk and trainers invite members.
  const path = useLocation().pathname
  const canInviteTrainer = path.startsWith('/owner')
  // A link turns from Waiting to Used when someone sends the form; reviewing that sign-up happens under To review.
  const staff = path.startsWith('/owner') || path.startsWith('/reception')
  useRealtimeInvalidate({ table: 'registration_requests', queryKey: ['owner', 'invitations'], enabled: staff })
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
      <h1 className="mb-4 text-4xl font-black">Sign-ups</h1>

      <Sheet open={adding} onClose={() => setAdding(false)} title="New invitation" size="md">
        <form onSubmit={(e) => { e.preventDefault(); onCreate() }} className="flex flex-col gap-5">
          {canInviteTrainer && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm text-muted-foreground">Joining as</span>
              <FilterTabs label="Joining as" value={type} onChange={setType} tabs={[{ id: 'MEMBER', label: 'Member' }, { id: 'TRAINER', label: 'Trainer' }]} />
            </div>
          )}
          <SelectField label="Link works for" value={minutes} onChange={(e) => setMinutes(e.target.value)}>
            {EXPIRY.map((e) => (
              <option key={e.v} value={e.v}>{e.l}</option>
            ))}
          </SelectField>
          {create.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't create the invitation. Try again.</p>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setAdding(false)} className="h-12 rounded-full border px-8 text-sm font-medium hover:bg-foreground/10">Cancel</button>
            <button type="submit" disabled={create.isPending} className={`${primaryBtn} sm:px-8`}>{create.isPending ? <><Spinner />Creating…</> : 'Create link'}</button>
          </div>
        </form>
      </Sheet>

      <Sheet open={!!link} onClose={() => setLink(null)} title="Sign-up link" size="md">
        {link && (
          <div className="flex flex-col gap-4">
            {/* The pass: the gym's own mark and name over the accent, the code on a white plate, the link under it. */}
            <div className="overflow-hidden rounded-[var(--radius-lg)] border bg-card">
              <div className="flex items-center gap-3 bg-accent px-5 py-4 text-accent-foreground">
                <img src={gymLogoUrl(gym.data) ?? APP_ICON} alt="" className="size-11 shrink-0 rounded-full bg-white object-cover p-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-black leading-tight">{gym.data?.gym_name ?? 'Your gym'}</p>
                  <p className="text-sm font-semibold opacity-80">Invitation for {link.name}</p>
                </div>
                <RowTag tone="warn">Shown once</RowTag>
              </div>
              <div className="flex flex-col items-center gap-3 px-5 py-6">
                <div className="rounded-[var(--radius-lg)] bg-white p-4 shadow-[0_8px_24px_-12px_rgb(0_0_0/0.45)]">
                  <QRCodeSVG value={link.url} size={176} level="M" fgColor="#111111" />
                </div>
                <p className="text-sm font-semibold text-muted-foreground">Scan with the phone camera, or send the link</p>
              </div>
              <div className="flex items-center gap-2 border-t border-dashed px-5 py-3">
                <p className="min-w-0 flex-1 break-all font-mono text-xs text-muted-foreground">{link.url}</p>
                <button
                  type="button"
                  aria-label="Copy link"
                  className="grid size-11 shrink-0 place-items-center rounded-full border"
                  onClick={async () => {
                    try { await navigator.clipboard.writeText(link.url); setCopied(true) } catch { setCopied(false) }
                  }}
                >
                  {copied ? <Check size={18} weight="bold" aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
                </button>
              </div>
            </div>
            {/* Running on this computer only (no VITE_APP_URL): a phone cannot open a localhost link. Say so instead of
                handing out a QR code that fails. */}
            {/^https?:\/\/(localhost|127\.0\.0\.1)/.test(appUrl) && (
              <p role="alert" className="rounded-[var(--radius-md)] border border-[var(--occ-mid-bg)] p-3 text-sm font-semibold">
                This link only opens on this computer. Set VITE_APP_URL to the app's real address so phones can open it.
              </p>
            )}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setLink(null)} className="h-12 rounded-full border px-8 text-sm font-medium hover:bg-foreground/10">Done</button>
              <button
                type="button"
                className={`${primaryBtn} sm:px-8`}
                onClick={async () => {
                  try { await navigator.clipboard.writeText(link.url); setCopied(true) } catch { setCopied(false) }
                }}
              >
                <Copy size={18} aria-hidden="true" />{copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
          </div>
        )}
      </Sheet>

      {list.data?.length === 0 && !adding ? (
        <EmptyAdd label="New invitation" hint="No invitations yet." onClick={() => setAdding(true)} />
      ) : (
        <QueryList query={list} emptyTitle="No invitations yet">
          {(rows) => (
            <ListCard title="Recent" actions={!adding && <AddAction label="New invitation" onClick={() => setAdding(true)} />}>
              {rows.map((i) => (
                <CompactRow
                  key={i.id}
                  title={i.intended_name.trim() || (i.registration_type === 'TRAINER' ? 'Trainer invite' : 'Member invite')}
                  tag={<RowTag tone={i.status === 'REDEEMED' ? 'good' : i.status === 'REVOKED' ? 'warn' : 'neutral'}>{STATUS[i.status] ?? i.status}</RowTag>}
                  meta={`${i.registration_type === 'TRAINER' ? 'Trainer · ' : ''}${i.status === 'ACTIVE' ? 'Expires' : 'Expired'} ${shortDate(i.expires_at)}, ${shortTime(i.expires_at)}`}
                />
              ))}
            </ListCard>
          )}
        </QueryList>
      )}
    </>
  )
}
