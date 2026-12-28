import { Cake, Check, Checks, Confetti, FlagBanner, Flame, FlowerLotus, FlowerTulip, HandHeart, HandsPraying, HandWaving, HourglassMedium, MoonStars, Palette, Receipt, Sun, TreeEvergreen, UsersThree, WhatsappLogo, XCircle, type Icon } from '@phosphor-icons/react'
import { useMemo, useRef, useState } from 'react'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { SearchField, STICKY_PAGE, STICKY_SHEET } from '@/components/shared/SearchField'
import { Sheet } from '@/components/shared/Sheet'
import { useGymProfile } from '@/features/public/api'
import { normalizeIndianPhone, openWhatsApp, waHref, waShare } from '@/lib/contact'
import { formatDate, formatINR } from '@/lib/format'
import { todayIst } from '../../owner/ist'
import { useDues } from '../billing-api'
import { useMemberDirectory, type DirectoryRow } from '../members-api'
import { REMINDERS, WISHES, type Audience, type Template } from './templates'
import { btn } from '@/components/shared/styles'

// Pick a ready-made message, then go through the people it is for, one tap each. Every send opens WhatsApp with the text typed; the
// person sending taps send there. WhatsApp links reach one number at a time, and nothing is sent by the app itself.

const daysLeft = (end: string, today: string) => Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)
const endDate = (end: string | null) => (end ? formatDate(`${end}T00:00:00+05:30`) : '')

function isFor(audience: Audience, m: DirectoryRow, today: string) {
  if (audience === 'ending') return m.member_class === 'ACTIVE' && m.sub_status === 'ACTIVE' && !!m.sub_end && daysLeft(m.sub_end, today) >= 0 && daysLeft(m.sub_end, today) <= 7
  if (audience === 'expired') return m.member_class === 'EXPIRED'
  if (audience === 'inactive') return m.member_class === 'INACTIVE'
  if (audience === 'birthday') return m.member_class === 'ACTIVE' && m.date_of_birth?.slice(5) === today.slice(5)
  return m.member_class === 'ACTIVE'
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const REMINDER_LOOK: Record<string, { colour: string; Icon: Icon }> = {
  due: { colour: 'orange', Icon: Receipt },
  ending: { colour: 'yellow', Icon: HourglassMedium },
  expired: { colour: 'pink', Icon: XCircle },
  birthday: { colour: 'blue', Icon: Cake },
  'miss-you': { colour: 'lilac', Icon: HandWaving },
}
/** The month each festival usually falls in, only to put the next one first. */
const WISH_LOOK: Record<string, { month: number; Icon: Icon }> = {
  'new-year': { month: 1, Icon: Confetti }, 'makar-sankranti': { month: 1, Icon: Sun }, 'republic-day': { month: 1, Icon: FlagBanner }, holi: { month: 3, Icon: Palette },
  eid: { month: 3, Icon: MoonStars }, 'independence-day': { month: 8, Icon: FlagBanner }, 'raksha-bandhan': { month: 8, Icon: HandHeart }, 'ganesh-chaturthi': { month: 9, Icon: FlowerLotus },
  onam: { month: 9, Icon: FlowerTulip }, navratri: { month: 10, Icon: HandsPraying }, diwali: { month: 11, Icon: Flame }, gurpurab: { month: 11, Icon: HandsPraying }, christmas: { month: 12, Icon: TreeEvergreen },
}

export default function MessagesPage() {
  const [today] = useState(todayIst)
  const directory = useMemberDirectory()
  const [open, setOpen] = useState<Template | null>(null)
  // Who has had WhatsApp opened, per message, until the page is left.
  const [opened, setOpened] = useState<Set<string>>(new Set())
  const [all, setAll] = useState(false)
  const [q, setQ] = useState('')
  const dues = useDues(null).data
  const owed = useMemo(() => {
    const by = new Map<string, number>()
    for (const d of dues ?? []) by.set(d.member_user_id, (by.get(d.member_user_id) ?? 0) + Number(d.balance))
    return by
  }, [dues])
  const gym = useGymProfile().data?.gym_name ?? 'your gym'
  const now = Number(today.slice(5, 7))
  const reached = (t: Template) => (directory.data ?? []).filter((m) => (t.audience === 'owing' ? owed.has(m.user_id) : isFor(t.audience, m, today)))
  const typed = q.trim().toLowerCase()
  const hit = (t: Template) => `${t.label} ${t.text({ name: '', end: '', gym })}`.toLowerCase().includes(typed)
  const reminders = ['due', 'ending', 'expired', 'birthday', 'miss-you'].map((id) => REMINDERS.find((t) => t.id === id)!).filter(hit)
  const wishes = [...WISHES].sort((a, b) => ((WISH_LOOK[a.id].month - now + 12) % 12) - ((WISH_LOOK[b.id].month - now + 12) % 12)).filter(hit)
  const words = (t: Template) => t.text({ name: '', end: '', gym })

  /** One message: tapping it goes through the people; the WhatsApp button opens WhatsApp at once, which asks who it goes to. */
  const line = (t: Template, I: Icon, colour: string, under: string) => (
    <Row key={t.id} title={t.label.replace(/ wish$/, '')} line={under} onClick={() => setOpen(t)}
      avatar={<span className="flex w-10 shrink-0 justify-center" style={{ color: `var(--ref-${colour})` }}><I size={28} weight="fill" aria-hidden="true" /></span>}
      menu={<a href={waShare(words(t))} target="_blank" rel="noreferrer" aria-label={`Open ${t.label} in WhatsApp`} className="kit-press grid size-12 shrink-0 place-items-center rounded-full hover:bg-foreground/10"><WhatsappLogo size={28} weight="fill" color="#25D366" aria-hidden="true" /></a>} />
  )
  const many = (n: number) => (n === 0 ? 'Nobody now' : n === 1 ? '1 person' : `${n} people`)
  const grid = '[&>ul]:lg:grid [&>ul]:lg:grid-cols-2'

  return (
    <>
      <PageHead title="Messages" />
      <div className={`${STICKY_PAGE} -mt-2 mb-2`}><SearchField value={q} onChange={setQ} label="Search messages" className="lg:w-96" /></div>
      {directory.isLoadingError && <p role="alert" className="mb-4 text-base">Couldn’t load members. <button onClick={() => directory.refetch()} className="min-h-11 underline">Try again</button></p>}

      {reminders.length > 0 && (
        <RowGroup title="Reminders" className={`mb-6 ${grid}`}>
          {reminders.map((t) => line(t, REMINDER_LOOK[t.id].Icon, REMINDER_LOOK[t.id].colour, directory.data ? many(reached(t).length) : '…'))}
        </RowGroup>
      )}
      {wishes.length > 0 && (
        <RowGroup title="Wishes" className={grid}>
          {(all || typed ? wishes : wishes.slice(0, 4)).map((t, i) => line(t, WISH_LOOK[t.id].Icon, ['orange', 'yellow', 'pink', 'lilac'][i % 4], MONTHS[WISH_LOOK[t.id].month - 1]))}
        </RowGroup>
      )}
      {!typed && <button type="button" onClick={() => setAll((v) => !v)} className={btn('secondary', 'lg', 'mt-4 max-lg:w-full')}>{all ? 'Show fewer' : 'More wishes'}</button>}
      {reminders.length + wishes.length === 0 && <p className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4 text-base">No message matches</p>}

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.label ?? 'Message'} size="xl">
        {open && <Send key={open.id} template={open} people={reached(open)} everyone={directory.data ?? []} owed={owed} opened={opened} onOpened={(key) => setOpened((o) => new Set(o).add(key))} />}
      </Sheet>
    </>
  )
}

/** Who it goes to beside the message as WhatsApp shows it. "All" shows the general wording; a person shows theirs, and tapping them again goes back to All. */
function Send({ template, people, everyone, owed, opened, onOpened }: { template: Template; people: DirectoryRow[]; everyone: DirectoryRow[]; owed: Map<string, number>; opened: Set<string>; onOpened: (key: string) => void }) {
  const gym = useGymProfile().data?.gym_name ?? 'your gym'
  const [q, setQ] = useState('')
  /** null is All. */
  const [picked, setPicked] = useState<DirectoryRow | null>(null)
  const message = useRef<HTMLDivElement>(null)
  const key = (m: DirectoryRow) => `${template.id}:${m.user_id}`
  const canReach = people.filter((m) => normalizeIndianPhone(m.phone))
  const left = canReach.filter((m) => !opened.has(key(m)))
  const done = canReach.length - left.length
  // With All picked, sending starts with the first person not messaged yet.
  const next = picked ?? left[0] ?? null
  const text = (m: DirectoryRow | null) => template.text({ name: m?.full_name?.split(' ')[0] ?? '', end: endDate(m?.sub_end ?? null), gym, due: m && owed.has(m.user_id) ? formatINR(owed.get(m.user_id)!) : undefined })
  const typed = q.trim().toLowerCase()
  const rows = typed ? everyone.filter((m) => `${m.full_name ?? ''} ${m.phone ?? ''}`.toLowerCase().includes(typed)) : people
  const paged = usePaged(rows)
  const name = (m: DirectoryRow) => m.full_name ?? m.phone ?? 'Member'
  const first = (m: DirectoryRow) => name(m).split(' ')[0]
  const line = (m: DirectoryRow) =>
    !normalizeIndianPhone(m.phone) ? 'No phone number'
    : template.audience === 'owing' && owed.has(m.user_id) ? `Owes ${formatINR(owed.get(m.user_id)!)}`
    : template.audience === 'ending' && m.sub_end ? `Ends ${endDate(m.sub_end)}`
    : template.audience === 'expired' && m.sub_end ? `Ended ${endDate(m.sub_end)}` : (m.phone ?? '')
  const pick = (m: DirectoryRow | null) => {
    setPicked(m && picked?.user_id === m.user_id ? null : m)
    // On a phone the message sits above the list: bring it back into view, so the change is seen.
    message.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  // Sent: on to the next person, or back to All when nobody is left.
  const sent = (m: DirectoryRow) => { onOpened(key(m)); setPicked(left.find((x) => x.user_id !== m.user_id) ?? null) }
  const PICKED = { label: 'Picked', tone: 'info' as const }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2 lg:items-start">
      <div ref={message} className="flex scroll-mt-4 flex-col gap-2 lg:sticky lg:top-0 lg:order-last">
        <p role="status" className="text-base font-bold">{picked ? `To ${name(picked)}` : 'To all'}</p>
        <div className="rounded-[var(--radius-lg)] bg-[var(--wa-chat)] p-3 text-[var(--wa-text)]">
          <div className="ml-auto max-w-[92%] rounded-2xl rounded-tr-sm bg-[var(--wa-bubble)] px-4 pb-2 pt-3">
            <p key={picked?.user_id ?? 'all'} className="page-in whitespace-pre-wrap text-base leading-6">{text(picked)}</p>
            <p className="mt-1 flex justify-end text-[var(--wa-tick)]"><Checks size={18} weight="bold" aria-hidden="true" /></p>
          </div>
        </div>
        {next && (
          <button type="button" onClick={() => { openWhatsApp(waHref(next.phone, text(next))!); sent(next) }} className={btn('primary', 'cta', 'w-full')}>
            <WhatsappLogo weight="fill" aria-hidden="true" />{picked ? `Send to ${first(next)}` : `Send one by one, ${first(next)} first`}
          </button>
        )}
        {/* wa.me without a number: WhatsApp itself asks who it goes to (a person, a group, a status). */}
        {!picked && (
          <a href={waShare(text(null))} target="_blank" rel="noreferrer" className={btn(next ? 'secondary' : 'primary', next ? 'lg' : 'cta', 'w-full')}>
            Send to a group or status
          </a>
        )}
        {done > 0 && (
          <div className="mt-2">
            <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-foreground/15"><div className="h-full origin-left rounded-full bg-[var(--success)] transition-transform duration-[var(--dur-move)]" style={{ transform: `scaleX(${done / canReach.length})` }} /></div>
            <p role="status" className="mt-2 text-base font-bold">{done === canReach.length ? `All ${done} opened in WhatsApp` : `${done} of ${canReach.length} opened in WhatsApp`}</p>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className={`${STICKY_SHEET} -my-2`}><SearchField value={q} onChange={setQ} label="Search any member by name or phone" placeholder="Search any member" /></div>
        <ul className="flex flex-col gap-2">
          <Row avatar={<Avatar><UsersThree size={24} weight="fill" aria-hidden="true" /></Avatar>} title="All" line={people.length === 1 ? '1 person' : `${people.length} people`} status={picked ? undefined : PICKED} onClick={() => pick(null)} />
          {paged.rows.map((m) => {
            const was = opened.has(key(m))
            const phone = !!normalizeIndianPhone(m.phone)
            return <Row key={m.user_id} avatar={was ? <Avatar><Check size={24} weight="bold" aria-hidden="true" /></Avatar> : <Avatar name={m.full_name} />} title={name(m)} line={line(m)}
              status={picked?.user_id === m.user_id ? PICKED : was ? { label: 'Opened', tone: 'good' } : undefined} onClick={phone ? () => pick(m) : undefined} />
          })}
        </ul>
        {rows.length === 0 && <p className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4 text-base">{typed ? 'No one matches' : 'No one needs this message now'}</p>}
        <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
      </div>
    </div>
  )
}
