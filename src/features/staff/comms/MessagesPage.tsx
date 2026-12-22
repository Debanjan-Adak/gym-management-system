import { Check, Checks, Confetti, FlagBanner, Flame, FlowerLotus, FlowerTulip, HandHeart, HandsPraying, HandWaving, HourglassMedium, MoonStars, Palette, Sun, TreeEvergreen, UsersThree, WhatsappLogo, XCircle, type Icon } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { Block, PageHead, Row, type Tone } from '@/components/kit'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { SearchField } from '@/components/shared/SearchField'
import { Sheet } from '@/components/shared/Sheet'
import { useGymProfile } from '@/features/public/api'
import { normalizeIndianPhone, waHref } from '@/lib/contact'
import { formatDate } from '@/lib/format'
import { todayIst } from '../../owner/ist'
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
  return m.member_class === 'ACTIVE'
}

const REMINDER_LOOK: Record<string, { label: string; note: string; tone: Tone; Icon: Icon }> = {
  ending: { label: 'Plan ending', note: 'Within 7 days', tone: 'orange', Icon: HourglassMedium },
  expired: { label: 'Expired', note: 'Plan has ended', tone: 'pink', Icon: XCircle },
  'miss-you': { label: 'Not coming', note: 'Bring them back', tone: 'lilac', Icon: HandWaving },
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
  const now = Number(today.slice(5, 7))
  const wishes = [...WISHES].sort((a, b) => ((WISH_LOOK[a.id].month - now + 12) % 12) - ((WISH_LOOK[b.id].month - now + 12) % 12))
  const reached = (t: Template) => (directory.data ?? []).filter((m) => isFor(t.audience, m, today))

  return (
    <>
      <PageHead title="Messages" />
      {directory.isError && <p role="alert" className="mb-4 text-base">Couldn’t load members. <button onClick={() => directory.refetch()} className="min-h-11 underline">Try again</button></p>}

      <section aria-label="Reminders" className="mb-8">
        <h2 className="mb-2 text-lg font-extrabold leading-6">Reminders</h2>
        <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-3">
          {REMINDERS.map((t, i) => {
            const look = REMINDER_LOOK[t.id]
            return <Block key={t.id} tone={look.tone} icon={look.Icon} label={look.label} note={look.note} loading={directory.isPending} figure={directory.data ? String(reached(t).length) : '–'} onOpen={() => setOpen(t)} className={i === 0 ? 'max-lg:col-span-2' : ''} />
          })}
        </div>
      </section>

      <section aria-label="Wishes">
        <h2 className="mb-2 text-lg font-extrabold leading-6">Wishes</h2>
        <ul className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-6">
          {(all ? wishes : wishes.slice(0, 6)).map((t, i) => {
            const WishIcon = WISH_LOOK[t.id].Icon
            return (
              <li key={t.id}>
                {/* The next one coming up is in colour. */}
                <button type="button" onClick={() => setOpen(t)} className={`kit-tone-${i === 0 ? 'yellow' : 'ink'} kit-card kit-openable flex h-full min-h-28 w-full flex-col justify-between gap-3 rounded-[var(--radius-lg)] p-4 text-left`}>
                  <span className="text-base font-bold leading-5">{t.label.replace(/ wish$/, '')}</span>
                  <WishIcon size={40} weight="fill" className="kit-icon -ml-1" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
        <button type="button" onClick={() => setAll((v) => !v)} className={btn('secondary', 'lg', 'mt-4 max-lg:w-full')}>{all ? 'Show fewer' : 'More wishes'}</button>
      </section>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.label ?? 'Message'} size="xl">
        {open && <Send key={open.id} template={open} people={reached(open)} everyone={directory.data ?? []} opened={opened} onOpened={(key) => setOpened((o) => new Set(o).add(key))} />}
      </Sheet>
    </>
  )
}

/** Who it goes to beside the message as WhatsApp shows it. "All" shows the general wording; a person shows theirs, and tapping them again goes back to All. */
function Send({ template, people, everyone, opened, onOpened }: { template: Template; people: DirectoryRow[]; everyone: DirectoryRow[]; opened: Set<string>; onOpened: (key: string) => void }) {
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
  const text = (m: DirectoryRow | null) => template.text({ name: m?.full_name?.split(' ')[0] ?? '', end: endDate(m?.sub_end ?? null), gym })
  const typed = q.trim().toLowerCase()
  const rows = typed ? everyone.filter((m) => `${m.full_name ?? ''} ${m.phone ?? ''}`.toLowerCase().includes(typed)) : people
  const paged = usePaged(rows)
  const name = (m: DirectoryRow) => m.full_name ?? m.phone ?? 'Member'
  const first = (m: DirectoryRow) => name(m).split(' ')[0]
  const line = (m: DirectoryRow) =>
    !normalizeIndianPhone(m.phone) ? 'No phone number'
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
          <a href={waHref(next.phone, text(next)) ?? undefined} target="_blank" rel="noreferrer" onClick={() => sent(next)} className={btn('primary', 'cta', 'w-full')}>
            <WhatsappLogo weight="fill" aria-hidden="true" />{picked ? `Send to ${first(next)}` : `Send one by one, ${first(next)} first`}
          </a>
        )}
        {/* wa.me without a number: WhatsApp itself asks who it goes to (a person, a group, a status). */}
        {!picked && (
          <a href={`https://wa.me/?text=${encodeURIComponent(text(null))}`} target="_blank" rel="noreferrer" className={btn(next ? 'secondary' : 'primary', next ? 'lg' : 'cta', 'w-full')}>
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
        <SearchField value={q} onChange={setQ} label="Search any member by name or phone" placeholder="Search any member" />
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
