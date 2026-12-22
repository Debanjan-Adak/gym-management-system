import { Check, Copy, WhatsappLogo } from '@phosphor-icons/react'
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { Field } from '@/components/shared/Field'
import { Choice } from '@/components/shared/FormParts'
import { Pager, usePaged } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { Row, RowGroup } from '@/components/kit'
import { Spinner } from '@/components/ui/spinner'
import { useCreateInvitation, useInvitations } from '@/features/owner/api'
import { useGymProfile } from '@/features/public/api'
import { appUrl } from '@/lib/app-url'
import { waShare } from '@/lib/contact'
import { shortDate, shortTime } from '@/lib/short'
import { toast } from '@/lib/toast'
import { inviteText } from './comms/wa-text'

type Kind = 'MEMBER' | 'TRAINER'
const WHO = [{ value: 'MEMBER' as Kind, label: 'Member' }, { value: 'TRAINER' as Kind, label: 'Trainer' }]
const EXPIRY = [{ value: 60, label: '1 hour' }, { value: 1440, label: '1 day' }, { value: 10080, label: '7 days' }]
const STATUS: Record<string, string> = { ACTIVE: 'Waiting', REDEEMED: 'Used', REVOKED: 'Cancelled' }

/** Registering someone means giving them a link: they fill in the form on their own phone. Pick how long it works, then send it on WhatsApp or show the QR code. Without a kind it asks who it is for. */
export function InviteWindow({ kind: given, onClose }: { kind?: Kind; onClose: () => void }) {
  const create = useCreateInvitation()
  const [kind, setKind] = useState<Kind>(given ?? 'MEMBER')
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const [minutes, setMinutes] = useState(1440)
  const [phone, setPhone] = useState('')
  const [copied, setCopied] = useState(false)
  const url = create.data ? `${appUrl}/register/${create.data}` : null
  const title = !given && !create.data ? 'Register' : kind === 'TRAINER' ? 'Register trainer' : 'Register member'
  const copy = () => navigator.clipboard.writeText(url!).then(() => setCopied(true), () => toast({ tone: 'info', title: 'Couldn’t copy' }))

  return (
    <Sheet open onClose={onClose} title={title}>
      {!url ? (
        <form onSubmit={(e) => { e.preventDefault(); create.mutate({ type: kind, minutes }) }} className="flex flex-col gap-6">
          <p className="text-base">You get a link. They fill in the form on their own phone.</p>
          {!given && <Choice label="Who" value={kind} options={WHO} onChange={setKind} />}
          <Choice label="Link works for" value={minutes} options={EXPIRY} onChange={setMinutes} />
          {create.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t make the link. Try again.</p>}
          <button type="submit" disabled={create.isPending} className={btn('primary', 'cta', 'w-full')}>{create.isPending ? <><Spinner />Making the link…</> : 'Make link'}</button>
        </form>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col items-center gap-4">
            <div className="rounded-[var(--radius-lg)] bg-white p-4"><QRCodeSVG value={url} size={176} level="M" fgColor="#111111" title="Sign-up code" /></div>
            <p className="text-center text-base">They can scan this now. It is shown only once.</p>
          </div>
          {/* Running on this computer only (no VITE_APP_URL): a phone cannot open a localhost link. */}
          {/^https?:\/\/(localhost|127\.0\.0\.1)/.test(appUrl) && (
            <p role="alert" className="rounded-[var(--radius-md)] border border-[var(--occ-mid-bg)] p-4 text-base">This link only opens on this computer. Set VITE_APP_URL to the app’s real address so phones can open it.</p>
          )}
          <Field label="Their WhatsApp number (optional)" type="tel" inputMode="tel" placeholder="10 digits" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <div className="flex flex-col gap-2">
            <a href={waShare(inviteText(url, kind === 'TRAINER', EXPIRY.find((e) => e.value === minutes)!.label, gym), phone)} target="_blank" rel="noreferrer" className={btn('primary', 'cta', 'w-full')}>
              <WhatsappLogo weight="fill" aria-hidden="true" />Send on WhatsApp
            </a>
            <button type="button" onClick={copy} className={btn('secondary', 'lg', 'w-full')}>
              {copied ? <Check weight="bold" aria-hidden="true" className="kit-swap" /> : <Copy weight="fill" aria-hidden="true" />}{copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  )
}

/** The links sent so far: waiting, used or ended. */
export function InviteList() {
  const list = useInvitations()
  const paged = usePaged(list.data ?? [])
  return (
    <QueryList query={list} emptyTitle="No links yet" skeleton={<RowGroup title="Links" loading />}>
      {(rows) => (
        <>
          <RowGroup title="Links" count={rows.length} className="[&>ul]:lg:grid [&>ul]:lg:grid-cols-2 [&>ul]:xl:grid-cols-3">
            {paged.rows.map((i) => {
              const over = i.status === 'ACTIVE' && new Date(i.expires_at) < new Date()
              return (
                <Row
                  key={i.id}
                  title={i.intended_name.trim() || (i.registration_type === 'TRAINER' ? 'Trainer invite' : 'Member invite')}
                  line={`${i.status === 'ACTIVE' && !over ? 'Until' : 'Ended'} ${shortDate(i.expires_at)}, ${shortTime(i.expires_at)}`}
                  status={{ label: over ? 'Ended' : (STATUS[i.status] ?? i.status), tone: i.status === 'REDEEMED' ? 'good' : i.status === 'ACTIVE' && !over ? 'warn' : 'neutral' }}
                />
              )
            })}
          </RowGroup>
          <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
        </>
      )}
    </QueryList>
  )
}
