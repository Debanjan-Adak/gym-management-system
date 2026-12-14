import { ChatText, Phone, WhatsappLogo } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { SelectField, TextAreaField, buttonRow } from '@/components/shared/Field'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, CompactRow, ListCard, StatStrip } from '@/components/shared/ListCard'
import { useAuth } from '@/features/auth/AuthProvider'
import { useGymProfile } from '@/features/public/api'
import { fillTemplate, normalizeIndianPhone, smsHref, telHref, waHref } from '@/lib/contact'
import { formatDate } from '@/lib/format'
import { todayIst } from '../../owner/ist'
import { FESTIVE_TEMPLATES } from './festive'
import { classLabel, useGroups, useMemberDirectory, useTemplates, type DirectoryRow } from '../members-api'

// Free, manual messaging. The app only opens WhatsApp, the SMS app or the dialer with the text ready;
// the person sending taps send themselves. Nothing is sent automatically.

type Pick = 'class' | 'group' | 'expiry'
type Channel = 'whatsapp' | 'sms' | 'call'
const CLASSES = [
  { value: 'ALL', label: 'All members' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'FROZEN', label: 'Frozen' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'BLOCKED', label: 'Blocked' },
]
const BUCKETS = [
  { value: '0-3', label: 'Ending in 0–3 days', min: 0, max: 3 },
  { value: '4-7', label: 'Ending in 4–7 days', min: 4, max: 7 },
  { value: '8-15', label: 'Ending in 8–15 days', min: 8, max: 15 },
]
const SMS_BATCH = 10

const daysLeft = (end: string | null, today: string) =>
  end ? Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000) : null

const big = 'inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-semibold'

export default function MessagesPage() {
  const { roles } = useAuth()
  const isStaff = roles.includes('OWNER') || roles.includes('RECEPTIONIST')
  const isOwner = roles.includes('OWNER')
  const base = roles.includes('OWNER') ? '/owner' : roles.includes('RECEPTIONIST') ? '/reception' : '/trainer'
  const [today] = useState(todayIst)

  const directory = useMemberDirectory()
  const groups = useGroups()
  const templates = useTemplates()
  const gym = useGymProfile().data?.gym_name ?? ''

  const [pick, setPick] = useState<Pick>('class')
  const [cls, setCls] = useState('ACTIVE')
  const [group, setGroup] = useState('')
  const [bucket, setBucket] = useState('0-3')
  // Opened from a festive wish on the Templates page (?template=festive-diwali): start with that text.
  const [params] = useSearchParams()
  const preset = roles.includes('OWNER') ? FESTIVE_TEMPLATES.find((t) => t.id === params.get('template')) : undefined
  const [templateId, setTemplateId] = useState(preset?.id ?? '')
  const [body, setBody] = useState<string>(preset?.body ?? '')
  const [channel, setChannel] = useState<Channel>('whatsapp')
  const [pos, setPos] = useState(0)
  const [sent, setSent] = useState(0)
  const [skipped, setSkipped] = useState(0)
  const [smsDone, setSmsDone] = useState<Set<number>>(new Set())

  const chosen = useMemo(() => {
    const rows = directory.data ?? []
    if (pick === 'group') return group ? rows.filter((m) => m.group_ids.includes(group)) : []
    if (pick === 'expiry') {
      const b = BUCKETS.find((x) => x.value === bucket)!
      return rows.filter((m) => {
        const d = daysLeft(m.sub_end, today)
        return m.member_class === 'ACTIVE' && m.sub_status === 'ACTIVE' && d !== null && d >= b.min && d <= b.max
      })
    }
    return rows.filter((m) =>
      cls === 'ALL' ? true : cls === 'FROZEN' ? m.member_class === 'ACTIVE' && m.sub_status === 'FROZEN' : m.member_class === cls)
  }, [directory.data, pick, group, bucket, cls, today])

  const reachable = chosen.filter((m) => normalizeIndianPhone(m.phone))
  const noPhone = chosen.length - reachable.length

  const restart = () => { setPos(0); setSent(0); setSkipped(0); setSmsDone(new Set()) }
  const textFor = (m: DirectoryRow) => fillTemplate(body, {
    name: m.full_name?.split(' ')[0] ?? '',
    plan: m.sub_plan,
    end_date: m.sub_end ? formatDate(`${m.sub_end}T00:00:00+05:30`) : '',
    days_left: daysLeft(m.sub_end, today),
    gym,
  })
  // One SMS goes to many people at once, so personal words are left blank.
  const groupText = fillTemplate(body, { gym })
  const personal = /\{(name|plan|end_date|days_left)\}/.test(body)

  const next = reachable[pos]
  const batches = Array.from({ length: Math.ceil(reachable.length / SMS_BATCH) }, (_, i) => reachable.slice(i * SMS_BATCH, (i + 1) * SMS_BATCH))

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Send messages</h1>

      <section aria-label="Who" className="mb-4 flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:max-w-2xl lg:p-5">
        <h2 className="text-lg font-extrabold leading-none">1. Who</h2>
        <div className="overflow-x-auto">
          <FilterTabs
            label="Choose members by"
            value={pick}
            onChange={(v) => { setPick(v); restart() }}
            tabs={[
              { id: 'class', label: 'Status' },
              ...(isStaff ? [{ id: 'group' as const, label: 'Group' }] : []),
              { id: 'expiry', label: 'Plan ending' },
            ]}
          />
        </div>
        {pick === 'class' && (
          <SelectField label="Status" name="m-class" value={cls} onChange={(e) => { setCls(e.target.value); restart() }}>
            {CLASSES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </SelectField>
        )}
        {pick === 'group' && (
          groups.data && groups.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">No groups yet. {roles.includes('OWNER') && <Link to="/owner/groups" className="underline">Make a group</Link>}</p>
          ) : (
            <SelectField label="Group" name="m-group" value={group} onChange={(e) => { setGroup(e.target.value); restart() }}>
              <option value="">Choose a group</option>
              {(groups.data ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </SelectField>
          )
        )}
        {pick === 'expiry' && (
          <SelectField label="Plan ending" name="m-bucket" value={bucket} onChange={(e) => { setBucket(e.target.value); restart() }}>
            {BUCKETS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
          </SelectField>
        )}
        {directory.isPending ? <p className="text-sm text-muted-foreground">Loading members…</p> : directory.isError ? <p className="text-sm text-muted-foreground">Couldn&apos;t load members.</p> : (
          <StatStrip items={[{ label: 'With a phone number', value: reachable.length }, ...(noPhone > 0 ? [{ label: 'Left out, no number', value: noPhone }] : [])]} />
        )}
      </section>

      <section aria-label="Message" className="mb-4 flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:max-w-2xl lg:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold leading-none">2. Message</h2>
          {isStaff && <Link to={`${base}/templates`} className="text-sm underline">Edit templates</Link>}
        </div>
        <SelectField
          label="Template"
          name="m-template"
          value={templateId}
          onChange={(e) => {
            setTemplateId(e.target.value)
            const t = templates.data?.find((x) => x.id === e.target.value) ?? (isOwner ? FESTIVE_TEMPLATES.find((x) => x.id === e.target.value) : undefined)
            if (t) setBody(t.body)
          }}
        >
          <option value="">{templates.data && templates.data.length === 0 && !isOwner ? 'No templates yet, write below' : 'Write my own'}</option>
          {isOwner ? (
            <>
              {(templates.data ?? []).length > 0 && (
                <optgroup label="My templates">
                  {(templates.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </optgroup>
              )}
              <optgroup label="Festive wishes">
                {FESTIVE_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </optgroup>
            </>
          ) : (
            (templates.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)
          )}
        </SelectField>
        <TextAreaField label={`Text (${body.length}/1000)`} name="m-body" rows={5} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Hi {name}, your plan ends on {end_date}. – {gym}" />
        <p className="text-xs text-[var(--text-faint)]">Filled in for each member: {'{name} {plan} {end_date} {days_left} {gym}'}</p>
        {reachable[0] && body.trim() && (
          <div className="rounded-lg bg-secondary p-3 text-sm">
            <p className="mb-1 text-xs text-muted-foreground">Preview for {reachable[0].full_name ?? 'the first member'}</p>
            <p className="whitespace-pre-wrap">{textFor(reachable[0])}</p>
          </div>
        )}
      </section>

      <section aria-label="Send" className="flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:max-w-2xl lg:p-5">
        <h2 className="text-lg font-extrabold leading-none">3. Send</h2>
        <div className="overflow-x-auto">
          <FilterTabs
            label="Send by"
            value={channel}
            onChange={setChannel}
            tabs={[{ id: 'whatsapp', label: 'WhatsApp' }, { id: 'sms', label: 'SMS' }, { id: 'call', label: 'Call' }]}
          />
        </div>

        {reachable.length === 0 ? (
          <p className="text-sm text-muted-foreground">No one to send to. Choose other members above.</p>
        ) : channel === 'whatsapp' ? (
          !body.trim() ? (
            <p className="text-sm text-muted-foreground">Write a message first.</p>
          ) : next ? (
            <div className="flex flex-col gap-3">
              <p className="text-base">
                Next: <span className="font-semibold">{next.full_name ?? next.phone}</span> <span className="tabular-nums">({pos + 1}/{reachable.length})</span>
              </p>
              <a href={waHref(next.phone, textFor(next)) ?? undefined} target="_blank" rel="noreferrer" className={`${big} bg-accent text-accent-foreground`}>
                <WhatsappLogo size={22} weight="bold" aria-hidden="true" />
                Open WhatsApp
              </a>
              <div className={buttonRow}>
                <button type="button" onClick={() => { setSent((n) => n + 1); setPos((p) => p + 1) }} className={`${big} border`}>Sent</button>
                <button type="button" onClick={() => { setSkipped((n) => n + 1); setPos((p) => p + 1) }} className={`${big} border`}>Skip</button>
              </div>
              <StatStrip items={[{ label: 'Sent', value: sent }, { label: 'Skipped', value: skipped }, { label: 'Left', value: reachable.length - pos }]} />
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="font-semibold">All done</p>
              <StatStrip items={[{ label: 'Sent', value: sent }, { label: 'Skipped', value: skipped }]} />
              <button type="button" onClick={restart} className="h-10 w-fit rounded-full border px-4 text-sm font-medium">Start again</button>
            </div>
          )
        ) : channel === 'sms' ? (
          !body.trim() ? (
            <p className="text-sm text-muted-foreground">Write a message first.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {personal && <p className="text-sm text-muted-foreground">One SMS goes to up to {SMS_BATCH} people, so the name, plan and dates are left blank.</p>}
              <ul className="flex flex-col gap-2">
                {batches.map((b, i) => (
                  <li key={i}>
                    <a
                      href={smsHref(b.map((m) => m.phone), groupText) ?? undefined}
                      onClick={() => setSmsDone((s) => new Set(s).add(i))}
                      className={`${big} w-full justify-between border ${smsDone.has(i) ? 'text-muted-foreground' : ''}`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <ChatText size={20} aria-hidden="true" />
                        Group {i + 1}: {b.length} {b.length === 1 ? 'person' : 'people'}
                      </span>
                      <span className="text-sm">{smsDone.has(i) ? 'Opened' : 'Open SMS'}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )
        ) : (
          <ListCard>
            {reachable.map((m) => (
              <CompactRow
                key={m.user_id}
                avatar={<Avatar name={m.full_name} />}
                title={m.full_name ?? 'Member'}
                meta={`${classLabel(m)} · ${m.phone}`}
                value={
                  <a href={telHref(m.phone) ?? undefined} aria-label={`Call ${m.full_name ?? 'member'}`} className="grid size-11 place-items-center rounded-full border hover:bg-foreground/10">
                    <Phone size={20} weight="bold" aria-hidden="true" />
                  </a>
                }
              />
            ))}
          </ListCard>
        )}
      </section>
    </>
  )
}
