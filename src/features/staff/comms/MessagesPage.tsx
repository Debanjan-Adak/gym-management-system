import { Check, WhatsappLogo } from '@phosphor-icons/react'
import { useState } from 'react'
import { SelectField } from '@/components/shared/Field'
import { Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { SearchField } from '@/components/shared/SearchField'
import { useGymProfile } from '@/features/public/api'
import { normalizeIndianPhone, waHref } from '@/lib/contact'
import { formatDate } from '@/lib/format'
import { todayIst } from '../../owner/ist'
import { useMemberDirectory, type DirectoryRow } from '../members-api'
import { REMINDERS, WISHES, type Audience } from './templates'

// Pick a ready-made message, tap WhatsApp beside a name. The link opens WhatsApp with the text typed; the person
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

  const template = [...REMINDERS, ...WISHES].find((t) => t.id === id) ?? REMINDERS[0]
  const textFor = (m?: DirectoryRow) => template.text({ name: m?.full_name?.split(' ')[0] || 'friend', end: endDate(m?.sub_end ?? null), gym })

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Messages</h1>

      <div className="flex flex-col gap-4 lg:max-w-2xl">
        <SelectField label="Message" name="m-template" value={id} onChange={(e) => { setId(e.target.value); setOpened(new Set()) }}>
          {[...REMINDERS, ...WISHES].map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </SelectField>

        <QueryList query={directory} emptyTitle="No members yet" emptyHint="Members appear here once they have joined.">
          {(rows) => {
            const people = rows.filter((m) => isFor(template.audience, m, today))
            const shown = people.filter((m) => `${m.full_name ?? ''} ${m.phone ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
            return (
              <>
                <p className="whitespace-pre-wrap rounded-[var(--radius-lg)] bg-secondary p-4 text-base">{textFor(people[0])}</p>
                {people.length > 10 && <SearchField value={q} onChange={setQ} label="Search name or phone" />}
                <ListCard empty={shown.length ? undefined : people.length ? 'No one matches' : 'No one needs this message now'}>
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
      </div>
    </>
  )
}
