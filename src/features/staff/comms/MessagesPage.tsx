import { Check, Checks, WhatsappLogo, X } from '@phosphor-icons/react'
import { useState } from 'react'
import { Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { SearchField } from '@/components/shared/SearchField'
import { useGymProfile } from '@/features/public/api'
import { normalizeIndianPhone, waHref } from '@/lib/contact'
import { formatDate } from '@/lib/format'
import { todayIst } from '../../owner/ist'
import { useMemberDirectory, type DirectoryRow } from '../members-api'
import { REMINDERS, WISHES, type Audience } from './templates'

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
  const [find, setFind] = useState('')
  // Who has had WhatsApp opened for this message, until the page is left.
  const [opened, setOpened] = useState<Set<string>>(new Set())
  // Optional: one chosen member, so the message carries their name and goes to their number.
  const [pick, setPick] = useState('')
  const [chosen, setChosen] = useState<DirectoryRow | null>(null)
  const matches = pick.trim().length < 2 ? [] : (directory.data ?? []).filter((m) => m.member_class !== 'DELETED' && `${m.full_name ?? ''} ${m.phone ?? ''}`.toLowerCase().includes(pick.trim().toLowerCase())).slice(0, 5)

  const template = [...REMINDERS, ...WISHES].find((t) => t.id === id) ?? REMINDERS[0]
  const textFor = (m?: DirectoryRow) => template.text({ name: m?.full_name?.split(' ')[0] ?? '', end: endDate(m?.sub_end ?? null), gym })
  const found = [...REMINDERS, ...WISHES].filter((t) => t.label.toLowerCase().includes(find.trim().toLowerCase()))

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Messages</h1>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start">
        <section aria-label="Choose a message" className="flex flex-col gap-2 lg:col-start-1">
          {chosen ? (
            <div className="flex items-center gap-3 rounded-full border bg-card py-1.5 pl-2 pr-2">
              <Avatar name={chosen.full_name} />
              <span className="min-w-0 flex-1 truncate font-semibold">{chosen.full_name ?? chosen.phone}</span>
              <button type="button" aria-label="Choose someone else" onClick={() => { setChosen(null); setPick('') }} className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-foreground/10"><X size={18} aria-hidden="true" /></button>
            </div>
          ) : (
            <div className="relative">
              <SearchField value={pick} onChange={setPick} label="Send to one member (optional): name or phone" />
              {matches.length > 0 && (
                <ul className="mt-1 flex flex-col gap-1 rounded-[var(--radius-lg)] border bg-card p-2">
                  {matches.map((m) => (
                    <li key={m.user_id}>
                      <button type="button" onClick={() => { setChosen(m); setPick(''); setOpened(new Set()) }} className="flex min-h-11 w-full items-center gap-3 rounded-full px-2 text-left hover:bg-foreground/10">
                        <Avatar name={m.full_name} />
                        <span className="min-w-0 flex-1 truncate font-medium">{m.full_name ?? m.phone}</span>
                        <span className="shrink-0 text-sm text-muted-foreground">{m.phone ?? 'No number'}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <SearchField value={find} onChange={setFind} label="Search occasions and reminders" />
          <ul className="flex max-h-60 flex-col gap-1 overflow-y-auto overscroll-contain rounded-[var(--radius-lg)] border bg-card p-2 lg:max-h-80">
            {found.length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">No message by that name</li>}
            {found.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  aria-pressed={t.id === id}
                  onClick={() => { setId(t.id); setOpened(new Set()) }}
                  className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-full px-4 py-2 text-left text-base ${t.id === id ? 'bg-foreground font-semibold text-background' : 'hover:bg-foreground/10'}`}
                >
                  {t.label}
                  {t.id === id && <Check size={18} weight="bold" aria-hidden="true" className="shrink-0" />}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Preview" className="flex flex-col gap-3 lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {/* How it will look in WhatsApp. */}
          <div className="overflow-hidden rounded-[var(--radius-lg)] border bg-[var(--wa-chat)] text-[var(--wa-text)]">
            <div className="flex items-center gap-3 bg-[var(--wa-head)] px-4 py-3">
              <span className="grid size-10 place-items-center rounded-full bg-[var(--wa-muted)] text-[var(--wa-chat)]"><WhatsappLogo size={22} weight="fill" aria-hidden="true" /></span>
              <span className="min-w-0 truncate font-semibold">{chosen ? (chosen.full_name ?? chosen.phone) : gym}</span>
            </div>
            <div className="flex min-h-52 flex-col justify-end p-3 lg:min-h-80">
              <div className="ml-auto max-w-[92%] rounded-2xl rounded-tr-sm bg-[var(--wa-bubble)] px-4 pb-2 pt-3">
                <p className="whitespace-pre-wrap text-lg leading-7">{textFor(chosen ?? undefined)}</p>
                <p className="mt-1 flex justify-end text-[var(--wa-tick)]"><Checks size={18} weight="bold" aria-hidden="true" /></p>
              </div>
            </div>
          </div>
          {/* wa.me without a number: WhatsApp itself asks who it goes to (a person, a group, a status). */}
          <a href={(chosen && waHref(chosen.phone, textFor(chosen))) || `https://wa.me/?text=${encodeURIComponent(textFor(chosen ?? undefined))}`} target="_blank" rel="noreferrer" className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-accent px-6 text-base font-semibold text-accent-foreground">
            <WhatsappLogo size={22} weight="bold" aria-hidden="true" />
            {chosen ? `Send to ${chosen.full_name?.split(' ')[0] ?? 'member'} on WhatsApp` : 'Send on WhatsApp'}
          </a>
          {chosen && !normalizeIndianPhone(chosen.phone) && <p className="text-sm text-muted-foreground">No phone number saved for {chosen.full_name ?? 'this member'}, so WhatsApp will ask who to send it to.</p>}
        </section>

        <section aria-label="Send to a member" className="flex min-w-0 flex-col gap-3 lg:col-start-1">
        <QueryList query={directory} emptyTitle="No members yet" emptyHint="Members appear here once they have joined.">
          {(rows) => {
            const people = rows.filter((m) => isFor(template.audience, m, today))
            const shown = people.filter((m) => `${m.full_name ?? ''} ${m.phone ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
            return (
              <>
                {people.length > 10 && <SearchField value={q} onChange={setQ} label="Search name or phone" />}
                <ListCard title="Send to a member" empty={shown.length ? undefined : people.length ? 'No one matches' : 'No one needs this message now'}>
                  {shown.map((m) => {
                    const done = opened.has(m.user_id)
                    return (
                      <CompactRow
                        key={m.user_id}
                        avatar={<Avatar name={m.full_name} />}
                        title={m.full_name ?? m.phone}
                        meta={template.audience === 'ending' ? `Ends ${endDate(m.sub_end)}` : template.audience === 'expired' && m.sub_end ? `Ended ${endDate(m.sub_end)}` : m.phone}
                        value={!normalizeIndianPhone(m.phone) ? <span className="text-sm text-muted-foreground">No phone number</span> : (
                          <a
                            href={waHref(m.phone, textFor(m)) ?? undefined}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => setOpened((s) => new Set(s).add(m.user_id))}
                            aria-label={`${done ? 'Open again' : 'Send'} on WhatsApp to ${m.full_name ?? m.phone}`}
                            className={`inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ${done ? 'border text-muted-foreground' : 'bg-accent text-accent-foreground'}`}
                          >
                            {done ? <Check size={18} weight="bold" aria-hidden="true" /> : <WhatsappLogo size={18} weight="bold" aria-hidden="true" />}
                            {done ? 'Opened' : 'Send'}
                          </a>
                        )}
                      />
                    )
                  })}
                </ListCard>
              </>
            )
          }}
        </QueryList>
        </section>
      </div>
    </>
  )
}
