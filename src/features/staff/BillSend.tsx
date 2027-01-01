import { FilePdf, Key, WhatsappLogo } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { useGymProfile } from '@/features/public/api'
import { appUrl } from '@/lib/app-url'
import { waHref } from '@/lib/contact'
import { formatINR } from '@/lib/format'
import { toast } from '@/lib/toast'
import { useInvoice, type BillWithLines } from './billing-api'
import { billPdf, sendPdf } from './bill-share'
import { isPartPaid, leftWords } from './bill-lines'
import { fill, loginLines, savedBody, signed, useTemplates } from './comms/templates'
import { useGymName } from './comms/useGymName'
import { useMemberDirectory } from './members-api'
import { useMemberPayments } from './staff-api'
import { setTempPassword } from './temp-password'

/** The one way to send a bill. The PDF is made as soon as this is on screen and held in memory, so the tap goes straight
 *  to the share sheet: a phone refuses to open it after a wait. */
export function SendBillButton({ bill, look = 'primary', className = '' }: { bill: BillWithLines; look?: 'primary' | 'secondary'; className?: string }) {
  useTemplates() // the gym's own opening line for the message
  const profileName = useGymProfile().data?.gym_name
  const stamp = `${bill.id} ${bill.status} ${bill.amount_paid} ${bill.due_on}`
  const [made, setMade] = useState<{ stamp: string; pdf?: Blob } | null>(null)
  const [tries, setTries] = useState(0)
  const [late, setLate] = useState(false)
  const now = made?.stamp === stamp ? made : null
  useEffect(() => {
    let live = true
    setLate(false)
    const slow = setTimeout(() => setLate(true), 400)
    billPdf(bill).then(
      (pdf) => { if (live) setMade({ stamp, pdf }) },
      () => { if (live) { setMade({ stamp }); toast({ tone: 'bad', title: 'Couldn’t make the PDF', body: 'Try again, or print the bill.' }) } },
    )
    return () => { live = false; clearTimeout(slow) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp, tries])
  const pdf = now?.pdf
  const failed = !!now && !pdf
  return (
    <button type="button" disabled={!now} onClick={() => { if (pdf) void sendPdf(pdf, bill, profileName); else { setMade(null); setTries((n) => n + 1) } }} className={btn(look, 'cta', className)}>
      {!now && late ? <Spinner /> : <FilePdf weight="fill" aria-hidden="true" />}
      {failed ? 'Try the PDF again' : 'Send bill PDF'}
    </button>
  )
}

/** For a new member: set a temporary password, then open their own chat with how to sign in. The password stays in this
 *  component's memory only: it is not saved, logged or put in any template. */
function LoginDetails({ memberId }: { memberId: string }) {
  const member = useMemberDirectory().data?.find((m) => m.user_id === memberId)
  const gym = useGymName()
  useTemplates()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [password, setPassword] = useState<string | null>(null)
  if (!member?.email) return null
  const email = member.email
  const name = member.full_name?.trim() || 'this member'

  const run = async () => {
    setBusy(true)
    try {
      const done = await setTempPassword(memberId)
      if ('password' in done) setPassword(done.password!)
      else toast({ tone: 'bad', title: done.error })
    } catch {
      toast({ tone: 'bad', title: 'Couldn’t set a password. Try again.' })
    }
    setBusy(false)
    setAsking(false)
  }

  if (password) {
    const hello = signed(fill(savedBody('welcome'), { name: member.full_name?.trim().split(/\s+/)[0], plan: member.sub_plan, gym }).text, gym)
    const text = `${hello}\n\n${loginLines(appUrl, email, password)}`
    const wa = waHref(member.phone, text)
    return wa ? (
      <a href={wa} target="_blank" rel="noopener noreferrer" className={btn('primary', 'cta', 'w-full')}><WhatsappLogo weight="fill" aria-hidden="true" />Open their WhatsApp chat</a>
    ) : (
      <div className="rounded-[var(--radius-lg)] bg-secondary p-4">
        <p className="text-base font-bold">No phone number saved. Copy these.</p>
        <p className="mt-2 select-all whitespace-pre-wrap text-base [overflow-wrap:anywhere]">{loginLines(appUrl, email, password)}</p>
      </div>
    )
  }
  return (
    <>
      <button type="button" onClick={() => setAsking(true)} className={btn('secondary', 'cta', 'w-full')}><Key weight="fill" aria-hidden="true" />Send login details</button>
      <ConfirmSheet open={asking} title={`Send login details to ${name}?`} body="This sets a new temporary password. Any old one stops working."
        confirmLabel="Set password" pending={busy} onConfirm={() => void run()} onClose={() => setAsking(false)} />
    </>
  )
}

/** A bill with some money in and some still owed, said the same way wherever it is the headline. */
export function PartPaid({ bill }: { bill: BillWithLines }) {
  return (
    <>
      <p className="text-2xl font-black tabular-nums">Part paid: <span className="money">{formatINR(Number(bill.amount_paid))}</span> of {formatINR(Number(bill.total))}</p>
      <p className="text-lg font-bold tabular-nums text-destructive">{leftWords(bill)}</p>
    </>
  )
}

/** The step after a bill is saved or paid: what it came to, whose it is, and what to send. */
export function BillReady({ billId }: { billId: string }) {
  const q = useInvoice(billId)
  const bill = q.data
  const member = useMemberDirectory().data?.find((m) => m.user_id === bill?.member_user_id)
  const payments = useMemberPayments(bill?.member_user_id)
  if (q.isPending) return <SkeletonCard className="h-48 rounded-[var(--radius-lg)]" />
  if (!bill) return <p role="alert" className="text-base">The bill is saved. It couldn’t be shown. <button type="button" onClick={() => void q.refetch()} className="min-h-11 underline">Try again</button></p>

  const paid = Number(bill.amount_paid)
  const left = bill.status === 'DUE' ? Number(bill.total) - paid : 0
  // Their first payment ever, as far as the data can tell: the database does not say who has signed in before.
  const first = paid > 0 && !payments.isFetching && payments.data?.filter((p) => p.status === 'SUCCESS').length === 1
  const name = member?.full_name || (bill.billing_snapshot as { member_name?: string } | null)?.member_name || 'Member'
  return (
    <div className="flex flex-col gap-6">
      <div className="text-center">
        {isPartPaid(bill) ? <PartPaid bill={bill} /> : (
          <>
            <p className="text-base text-muted-foreground">{paid > 0 ? 'Paid' : 'Due'}</p>
            <p className={`text-4xl font-black tabular-nums ${paid > 0 ? 'money' : 'text-destructive'}`}>{formatINR(paid > 0 ? paid : left)}</p>
          </>
        )}
        <p className="mt-2 text-lg font-bold [overflow-wrap:anywhere]">{name}</p>
      </div>
      <div className="flex flex-col gap-2">
        <SendBillButton bill={bill} className="w-full" />
        {first && <LoginDetails memberId={bill.member_user_id} />}
      </div>
    </div>
  )
}
