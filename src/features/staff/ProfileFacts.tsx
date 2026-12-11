import type { ReactNode } from 'react'
import { DotText } from '@/components/shared/Figure'
import { useMemberRecent } from '@/features/owner/people-api'
import { formatINR } from '@/lib/format'
import { shortAgo } from '@/lib/short'
import { useMemberInvoices } from './billing-api'
import { idLabel, useFingerprintIds, type DirectoryRow } from './members-api'
import { useMemberTrainers, useStaffTrainers } from './TrainerPanel'

type Tone = 'green' | 'orange' | 'white'
const TONES: Record<Tone, string> = {
  green: 'bg-[var(--occ-low-bg)] text-[var(--occ-fg)]',
  orange: 'bg-accent text-accent-foreground',
  white: 'bg-tile-paper text-tile-paper-fg',
}

/** One fact as a small bento tile: label, a big value, one short line. Fixed sizes, one line each, so the grid never
 *  reflows. Tappable when it leads somewhere (the matching tab). */
export function FactTile({ label, value, sub, tone = 'white', onClick }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone; onClick?: () => void }) {
  const body = (
    <>
      <span className="block truncate text-[0.875rem] font-extrabold">{label}</span>
      {/* Numbers in the dot font; words and names ("Ended", "Not yet", a trainer) in regular bold type, which reads
          and fits better. Same rule as the member's membership tile. */}
      {typeof value === 'string' && !/\d/.test(value) && value !== '–' ? (
        <span className="mt-auto block truncate pt-2 text-2xl font-black leading-none">{value}</span>
      ) : (
        <span className="dot-num block truncate pt-2 text-[1.75rem] leading-none" style={{ marginTop: 'auto' }}>{typeof value === 'string' ? <DotText value={value} /> : value}</span>
      )}
      {sub && <span className="mt-1.5 block truncate text-[0.875rem] opacity-80">{sub}</span>}
    </>
  )
  const cls = `tile flex min-h-28 min-w-0 flex-col rounded-[var(--radius-lg)] p-4 text-left ${TONES[tone]}`
  return onClick ? <button type="button" onClick={onClick} className={cls}>{body}</button> : <div className={cls}>{body}</div>
}

const daysTo = (day: string) => Math.round((Date.parse(`${day}T00:00:00+05:30`) - Date.now()) / 86_400_000)

/** A member at a glance, for staff: plan, last visit, visits, fingerprint ID, dues and trainer as six tiles in a
 *  2-column bento (3 columns on PC), so the key facts fit one phone screen. Details stay in the tabs below. */
export function ProfileFacts({ member, onOpen }: { member: DirectoryRow; onOpen?: (tab: 'profile' | 'money' | 'visits') => void }) {
  const recent = useMemberRecent(member.user_id, 30)
  const ids = useFingerprintIds()
  const bills = useMemberInvoices(member.user_id)
  const links = useMemberTrainers(member.user_id)
  const trainers = useStaffTrainers()

  const visits = recent.data ?? []
  const last = visits.reduce<string | null>((a, v) => (!a || v.check_in > a ? v.check_in : a), null)
  const due = (bills.data ?? []).filter((b) => !b.voided_at).reduce((s, b) => s + Math.max(0, Number(b.total) - Number(b.amount_paid)), 0)
  const trainerId = links.data?.[0]?.trainer_user_id
  const trainer = trainerId ? trainers.data?.find((t) => t.user_id === trainerId)?.display_name ?? 'Assigned' : null
  const left = member.sub_end ? daysTo(member.sub_end) : null
  const active = member.member_class === 'ACTIVE'

  return (
    <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-3">
      <FactTile
        label="Plan"
        tone={active ? 'green' : 'orange'}
        value={left === null ? 'None' : left < 0 ? 'Ended' : left === 0 ? 'Today' : `${left} ${left === 1 ? 'day' : 'days'}`}
        sub={member.sub_plan ?? 'No plan yet'}
        onClick={onOpen && (() => onOpen('profile'))}
      />
      <FactTile label="Last seen" value={recent.isPending ? '–' : last ? shortAgo(last) : 'Not yet'} sub="last 30 days" onClick={onOpen && (() => onOpen('visits'))} />
      <FactTile label="Visits" value={recent.isPending ? '–' : visits.length} sub="last 30 days" onClick={onOpen && (() => onOpen('visits'))} />
      <FactTile label="Fingerprint" value={idLabel(ids.data?.get(member.user_id))?.replace(/^ID /, '') ?? '–'} sub={ids.data?.get(member.user_id)?.length ? 'linked' : 'not linked'} />
      <FactTile label="Dues" tone={due > 0 ? 'orange' : 'white'} value={bills.isPending ? '–' : formatINR(due)} sub={due > 0 ? 'to collect' : 'nothing owed'} onClick={onOpen && (() => onOpen('money'))} />
      <FactTile label="Trainer" value={links.isPending ? '–' : trainer ?? 'None'} sub={links.data?.[0] ? `${formatINR(Number(links.data[0].monthly_fee))} a month` : 'no trainer'} onClick={onOpen && (() => onOpen('profile'))} />
    </div>
  )
}
