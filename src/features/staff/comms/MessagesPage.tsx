import { Check, Checks, WhatsappLogo } from '@phosphor-icons/react'
import { useState, type ReactNode } from 'react'
import { PageHead, Row } from '@/components/kit'
import { SelectField } from '@/components/shared/Field'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { SearchField } from '@/components/shared/SearchField'
import { useGymProfile } from '@/features/public/api'
import { normalizeIndianPhone, waHref } from '@/lib/contact'
import { formatDate } from '@/lib/format'
import { todayIst } from '../../owner/ist'
import { useMemberDirectory, type DirectoryRow } from '../members-api'
import { REMINDERS, WISHES, type Audience } from './templates'
import { btn } from '@/components/shared/styles'

// Pick a ready-made message, then send it from WhatsApp directly or tap Send beside a member's name. The link opens WhatsApp with the text typed; the person
// sending taps send there. WhatsApp links reach one number at a time, and nothing is sent by the app itself.

const daysLeft = (end: string, today: string) => Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)
const endDate = (end: string | null) => (end ? formatDate(`${end}T00:00:00+05:30`) : '')

function isFor(audience: Audience, m: DirectoryRow, today: string) {
  if (audience === 'ending') return m.member_class === 'ACTIVE' && m.sub_status === 'ACTIVE' && !!m.sub_end && daysLeft(m.sub_end, today) >= 0 && daysLeft(m.sub_end, today) <= 7
  if (audience === 'expired') return m.member_class === 'EXPIRED'
  if (audience === 'inactive') return m.member_class === 'INACTIVE'
  return m.member_class === 'ACTIVE'
}

export default function MessagesPage() {
  const [today] = useState(todayIst)
  const directory = useMemberDirectory()
  const gym = useGymProfile().data?.gym_name ?? 'your gym'
  const [id, setId] = useState(REMINDERS[0].id)
  const [q, setQ] = useState('')
  // Who has had WhatsApp opened for this message, until the page is left.
  const [opened, setOpened] = useState<Set<string>>(new Set())
  // Optional: one chosen member from the list below. Their name goes into the preview and the send button goes to them.
  const [chosen, setChosen] = useState<DirectoryRow | null>(null)

  const template = [...REMINDERS, ...WISHES].find((t) => t.id === id) ?? REMINDERS[0]
  const textFor = (m?: DirectoryRow) => template.text({ name: m?.full_name?.split(' ')[0] ?? '', end: endDate(m?.sub_end ?? null), gym })

  const pickMessage = (next: string) => { setId(next); setOpened(new Set()) }
  const kind: 'reminder' | 'wish' = WISHES.some((t) => t.id === id) ? 'wish' : 'reminder'

  return (
    <>
      <PageHead title="Messages" />

      {/* In the order of the job: the occasion, the message, the person, send. */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-4">
        <section aria-label="Message" className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-6">
          {/* Type first, then the message of that type, so neither list mixes reminders with festivals. */}
          <FilterTabs label="Message type" value={kind} onChange={(k) => pickMessage((k === 'wish' ? WISHES : REMINDERS)[0].id)} tabs={[{ id: 'reminder', label: 'Reminders' }, { id: 'wish', label: 'Wishes' }]} />
          <SelectField label="Occasion" value={id} onChange={(e) => pickMessage(e.target.value)}>
            {(kind === 'wish' ? WISHES : REMINDERS).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </SelectField>
          {/* How it will look in WhatsApp. */}
          <div className="overflow-hidden rounded-[var(--radius-lg)] bg-[var(--wa-chat)] text-[var(--wa-text)]">
            <div className="flex items-center gap-3 bg-[var(--wa-head)] px-4 py-3">
              <WhatsappLogo size={28} weight="fill" className="shrink-0 text-[var(--wa-chat)]" aria-hidden="true" />
              <span className="min-w-0 truncate font-semibold">{chosen ? (chosen.full_name ?? chosen.phone) : gym}</span>
            </div>
            <div className="p-3">
              <div className="ml-auto max-w-[92%] rounded-2xl rounded-tr-sm bg-[var(--wa-bubble)] px-4 pb-2 pt-3">
                <p className="whitespace-pre-wrap text-base leading-6">{textFor(chosen ?? undefined)}</p>
                <p className="mt-1 flex justify-end text-[var(--wa-tick)]"><Checks size={18} weight="bold" aria-hidden="true" /></p>
              </div>
            </div>
          </div>
          {/* wa.me without a number: WhatsApp itself asks who it goes to (a person, a group, a status). */}
          <a href={(chosen && waHref(chosen.phone, textFor(chosen))) || `https://wa.me/?text=${encodeURIComponent(textFor(chosen ?? undefined))}`} target="_blank" rel="noreferrer" className={btn('primary', 'lg')}>
            <WhatsappLogo size={22} weight="bold" aria-hidden="true" />
            {chosen ? `Send to ${chosen.full_name?.split(' ')[0] ?? 'member'}` : 'Send on WhatsApp'}
          </a>
          {chosen && !normalizeIndianPhone(chosen.phone) && <p className="text-base text-muted-foreground">No phone number for {chosen.full_name ?? 'this member'}. WhatsApp will ask who to send it to.</p>}
        </section>

        <div className="min-w-0">
          <QueryList query={directory} emptyTitle="No members yet" emptyHint="Members appear here once they have joined.">
            {(rows) => {
              // Typing searches every member; with nothing typed, the list is who this message is for.
              const typed = q.trim().toLowerCase()
              const shown = typed ? rows.filter((m) => `${m.full_name ?? ''} ${m.phone ?? ''}`.toLowerCase().includes(typed)) : rows.filter((m) => isFor(template.audience, m, today))
              return (
                <People
                  rows={shown}
                  search={<SearchField value={q} onChange={setQ} label="Search a member by name or phone" placeholder="Search name or phone" />}
                  empty={typed ? 'No one matches' : 'No one needs this message now'}
                  chosen={chosen?.user_id}
                  onChoose={(m) => setChosen(chosen?.user_id === m.user_id ? null : m)}
                  line={(m) => (!typed && template.audience === 'ending' ? `Ends ${endDate(m.sub_end)}` : !typed && template.audience === 'expired' && m.sub_end ? `Ended ${endDate(m.sub_end)}` : (m.phone ?? ''))}
                  send={(m) => {
                    const done = opened.has(m.user_id)
                    return !normalizeIndianPhone(m.phone) ? <span className="kit-note shrink-0 pr-2 text-base">No phone</span> : (
                      <a
                        href={waHref(m.phone, textFor(m)) ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => { setOpened((o) => new Set(o).add(m.user_id)) }}
                        aria-label={`${done ? 'Open again' : 'Send'} on WhatsApp to ${m.full_name ?? m.phone}`}
                        className={`inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full text-base font-bold sm:px-4 ${done ? 'border' : 'bg-accent text-accent-foreground'}`}
                      >
                        {done ? <Check size={20} weight="bold" aria-hidden="true" /> : <WhatsappLogo size={20} weight="bold" aria-hidden="true" />}
                        <span className="max-sm:sr-only">{done ? 'Opened' : 'Send'}</span>
                      </a>
                    )
                  }}
                />
              )
            }}
          </QueryList>
        </div>
      </div>
    </>
  )
}

/** Who the message can go to. Tapping a name puts it in the message above; the button on the right opens WhatsApp. */
function People({ rows, search, empty, chosen, onChoose, line, send }: {
  rows: DirectoryRow[]; search: ReactNode; empty: string; chosen: string | undefined
  onChoose: (m: DirectoryRow) => void; line: (m: DirectoryRow) => string; send: (m: DirectoryRow) => ReactNode
}) {
  const paged = usePaged(rows)
  return (
    <div className="flex flex-col gap-2">
      <h2 className="flex min-h-12 items-center text-lg font-extrabold">Send to<span className="ml-2 tabular-nums text-muted-foreground">{rows.length}</span></h2>
      {search}
      {rows.length === 0 && <p className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4 text-base">{empty}</p>}
      <ul className="flex flex-col gap-2">
        {paged.rows.map((m) => (
          <Row
            key={m.user_id}
            avatar={chosen === m.user_id ? <Avatar><Check size={24} weight="bold" aria-label="In the message" /></Avatar> : <Avatar name={m.full_name} />}
            title={m.full_name ?? m.phone ?? 'Member'}
            line={line(m)}
            onClick={() => onChoose(m)}
            menu={send(m)}
          />
        ))}
      </ul>
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </div>
  )
}
