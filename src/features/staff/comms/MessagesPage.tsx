import { Cake, ChatText, Check, Checks, Confetti, FlagBanner, Flame, FlowerLotus, FlowerTulip, HandHeart, HandsPraying, HandWaving, HourglassMedium, MoonStars, Palette, PencilSimple, Plus, Receipt, Sun, TreeEvergreen, WhatsappLogo, XCircle, type Icon } from '@phosphor-icons/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { SearchField, STICKY_PAGE, STICKY_SHEET } from '@/components/shared/SearchField'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Field } from '@/components/shared/Field'
import { Sheet } from '@/components/shared/Sheet'
import { normalizeIndianPhone, openWhatsApp, waHref, waShare } from '@/lib/contact'
import { formatDate, formatINR } from '@/lib/format'
import { todayIst } from '../../owner/ist'
import { useDues } from '../billing-api'
import { useMemberDirectory, type DirectoryRow } from '../members-api'
import { toast } from '@/lib/toast'
import {
  BILL, bodyError, deleteTemplate, fill, groupText, MAX_BODY, PLACEHOLDERS, REMINDERS, saveTemplate, signed, templatesQuery, useTemplates, WELCOME, WISHES,
  type Audience, type Builtin, type Placeholder, type Saved,
} from './templates'
import { useGymName } from './useGymName'
import { btn } from '@/components/shared/styles'

// Pick a message, then go through the people it is for, one person at a time. Every send opens their own WhatsApp chat with the
// text typed; the person sending taps send there. Nothing is sent by the app itself. Owner and front desk can change the words.

const daysLeft = (end: string, today: string) => Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)
const endDate = (end: string | null) => (end ? formatDate(`${end}T00:00:00+05:30`) : '')

function isFor(audience: Audience | 'any', m: DirectoryRow, today: string) {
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

/** One message on the page: a built-in one (with the gym's words if edited) or one of their own. `saved` is its stored row. */
type Item = { id: string; key: string | null; label: string; audience: Audience | 'any'; kind: string; body: string; saved?: Saved }

const fromBuiltin = (b: Builtin, rows: Saved[]): Item => {
  const saved = rows.find((r) => r.key === b.key)
  return { id: b.key, key: b.key, label: b.label, audience: b.audience, kind: b.kind, body: saved?.body ?? b.body, saved }
}
const BLANK: Item = { id: 'new', key: null, label: '', audience: 'any', kind: 'REMINDER', body: '' }

export default function MessagesPage() {
  const [today] = useState(todayIst)
  const directory = useMemberDirectory()
  const templates = useTemplates()
  const [open, setOpen] = useState<{ id: string; edit: boolean } | null>(null)
  // Who has had WhatsApp opened, per message, until the page is left.
  const [opened, setOpened] = useState<Set<string>>(new Set())
  const [all, setAll] = useState(false)
  const [q, setQ] = useState('')
  // A trainer sends the gym's messages; the words and who owes money are for the owner and front desk.
  const trainer = useLocation().pathname.startsWith('/trainer')
  const dues = useDues(null, !trainer).data
  const owed = useMemo(() => {
    const by = new Map<string, number>()
    for (const d of dues ?? []) by.set(d.member_user_id, (by.get(d.member_user_id) ?? 0) + Number(d.balance))
    return by
  }, [dues])
  const gym = useGymName()
  const now = Number(today.slice(5, 7))
  const rows = templates.data ?? []
  const reached = (t: Item) => (directory.data ?? []).filter((m) => (t.audience === 'owing' ? owed.has(m.user_id) : isFor(t.audience, m, today)))
  const typed = q.trim().toLowerCase()
  const hit = (t: Item) => `${t.label} ${t.body}`.toLowerCase().includes(typed)
  const reminders = [...(trainer ? [] : ['due']), 'ending', 'expired', 'birthday', 'miss-you'].map((id) => fromBuiltin(REMINDERS.find((t) => t.key === id)!, rows))
  const wishes = [...WISHES].sort((a, b) => ((WISH_LOOK[a.key].month - now + 12) % 12) - ((WISH_LOOK[b.key].month - now + 12) % 12)).map((b) => fromBuiltin(b, rows))
  const own: Item[] = rows.filter((r) => !r.key).map((r) => ({ id: r.id, key: null, label: r.name, audience: 'any', kind: r.kind, body: r.body, saved: r }))
  const added = [fromBuiltin(WELCOME, rows), ...(trainer ? [] : [fromBuiltin(BILL, rows)])]
  const item = open && (open.id === 'new' ? BLANK : [...reminders, ...wishes, ...own, ...added].find((t) => t.id === open.id))
  const editing = !!open?.edit
  // The bill message only goes out with a bill, so it opens straight in the editor.
  const show = (t: Item) => setOpen({ id: t.id, edit: t.key === 'bill' })

  const line = (t: Item, I: Icon, colour: string, under: string) => (
    <Row key={t.id} title={t.label.replace(/ wish$/, '')} line={under} onClick={() => show(t)}
      avatar={<span className="flex w-10 shrink-0 justify-center" style={{ color: `var(--ref-${colour})` }}><I size={28} weight="fill" aria-hidden="true" /></span>} />
  )
  const many = (n: number) => (n === 0 ? 'Nobody now' : n === 1 ? '1 person' : `${n} people`)
  const grid = '[&>ul]:lg:grid [&>ul]:lg:grid-cols-2'
  const shownWishes = wishes.filter(hit)
  const shownReminders = reminders.filter(hit)
  const shownOwn = own.filter(hit)
  const shownAdded = added.filter(hit)

  return (
    <>
      <PageHead title="Messages" actions={trainer ? [] : [{ label: 'New message', Icon: Plus, onClick: () => setOpen({ id: 'new', edit: true }) }]} />
      <div className={`${STICKY_PAGE} -mt-2 mb-2`}><SearchField value={q} onChange={setQ} label="Search messages" className="lg:w-96" /></div>
      {directory.isLoadingError && <p role="alert" className="mb-4 text-base">Couldn’t load members. <button onClick={() => directory.refetch()} className="min-h-11 underline">Try again</button></p>}
      {templates.isLoadingError && <p role="alert" className="mb-4 text-base">Couldn’t load your messages. <button onClick={() => templates.refetch()} className="min-h-11 underline">Try again</button></p>}

      {shownOwn.length > 0 && (
        <RowGroup title="Your messages" className={`mb-6 ${grid}`}>
          {shownOwn.map((t) => line(t, ChatText, 'blue', t.body))}
        </RowGroup>
      )}
      {shownReminders.length > 0 && (
        <RowGroup title="Reminders" className={`mb-6 ${grid}`}>
          {shownReminders.map((t) => line(t, REMINDER_LOOK[t.id].Icon, REMINDER_LOOK[t.id].colour, directory.data ? many(reached(t).length) : '…'))}
        </RowGroup>
      )}
      {shownWishes.length > 0 && (
        <RowGroup title="Wishes" className={grid}>
          {(all || typed ? shownWishes : shownWishes.slice(0, 4)).map((t, i) => line(t, WISH_LOOK[t.id].Icon, ['orange', 'yellow', 'pink', 'lilac'][i % 4], MONTHS[WISH_LOOK[t.id].month - 1]))}
        </RowGroup>
      )}
      {!typed && <button type="button" onClick={() => setAll((v) => !v)} className={btn('secondary', 'lg', 'mt-4 max-lg:w-full')}>{all ? 'Show fewer' : 'More wishes'}</button>}
      {shownAdded.length > 0 && (
        <RowGroup title="New members and bills" className={`mt-6 ${grid}`}>
          {shownAdded.map((t) => line(t, t.id === 'bill' ? Receipt : HandWaving, t.id === 'bill' ? 'orange' : 'lilac', t.body))}
        </RowGroup>
      )}
      {shownOwn.length + shownReminders.length + shownWishes.length + shownAdded.length === 0 && <p className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4 text-base">No message matches</p>}

      <Sheet open={!!item} onClose={() => setOpen(null)} size={editing ? 'lg' : 'xl'}
        title={!item ? 'Message' : item.id === 'new' ? 'New message' : editing ? `Edit ${item.label.toLowerCase()}` : item.label}
        onBack={item && editing && item.id !== 'new' && item.key !== 'bill' ? () => setOpen({ id: item.id, edit: false }) : undefined}
        actions={item && !editing && !trainer && templates.data ? <button type="button" onClick={() => setOpen({ id: item.id, edit: true })} className={btn('secondary', 'sm')}><PencilSimple weight="fill" aria-hidden="true" />Edit</button> : undefined}>
        {item && (editing
          ? <Editor key={item.id} item={item} gym={gym} onDone={() => setOpen(item.id === 'new' || item.key === 'bill' ? null : { id: item.id, edit: false })} onGone={() => setOpen(null)} />
          : <Send key={item.id} item={item} people={reached(item)} everyone={directory.data ?? []} owed={owed} opened={opened} onOpened={(key) => setOpened((o) => new Set(o).add(key))} />)}
      </Sheet>
    </>
  )
}

const FIELD: Record<Placeholder, { chip: string; lacks: string }> = {
  name: { chip: 'Name', lacks: 'name' },
  plan: { chip: 'Plan', lacks: 'plan' },
  end_date: { chip: 'End date', lacks: 'plan end date' },
  amount: { chip: 'Amount', lacks: 'amount due' },
  gym: { chip: 'Gym', lacks: 'gym name' },
}

/** The message as WhatsApp shows it. */
function Bubble({ text }: { text: string }) {
  return (
    <div className="rounded-[var(--radius-lg)] bg-[var(--wa-chat)] p-3 text-[var(--wa-text)]">
      <div className="ml-auto max-w-[92%] rounded-2xl rounded-tr-sm bg-[var(--wa-bubble)] px-4 pb-2 pt-3">
        <p className="whitespace-pre-wrap text-base leading-6 [overflow-wrap:anywhere]">{text}</p>
        <p className="mt-1 flex justify-end text-[var(--wa-tick)]"><Checks size={18} weight="bold" aria-hidden="true" /></p>
      </div>
    </div>
  )
}

function Editor({ item, gym, onDone, onGone }: { item: Item; gym: string; onDone: () => void; onGone: () => void }) {
  const qc = useQueryClient()
  const area = useRef<HTMLTextAreaElement>(null)
  const [name, setName] = useState(item.label)
  const [body, setBody] = useState(item.body)
  const [asking, setAsking] = useState(false)
  const builtin = !!item.key
  const refresh = () => qc.invalidateQueries({ queryKey: templatesQuery.queryKey })
  const save = useMutation({
    mutationFn: () => saveTemplate({ id: item.saved?.id, key: item.key, name: builtin ? `Built-in: ${item.key}` : name.trim(), kind: item.kind, body: body.trim() }),
    onSuccess: async () => { await refresh(); toast({ tone: 'done', title: 'Message saved' }); onDone() },
  })
  const remove = useMutation({
    mutationFn: () => deleteTemplate(item.saved!.id),
    onSuccess: async () => {
      await refresh()
      toast({ tone: 'done', title: builtin ? 'Original text is back' : 'Message deleted' })
      if (builtin) onDone()
      else onGone()
    },
    onError: () => { setAsking(false); toast({ tone: 'bad', title: 'That didn’t work. Try again.' }) },
  })
  const wrong = (!builtin && !name.trim() ? 'Give it a name.' : null) ?? bodyError(body)
  const insert = (p: Placeholder) => {
    const at = area.current
    const from = at?.selectionStart ?? body.length
    const to = at?.selectionEnd ?? body.length
    const mark = `{${p}}`
    setBody(body.slice(0, from) + mark + body.slice(to))
    requestAnimationFrame(() => { at?.focus(); at?.setSelectionRange(from + mark.length, from + mark.length) })
  }
  const sample = signed(fill(body, { name: 'Asha', plan: 'Monthly', end_date: '12 Jan 2027', amount: '₹1,500', gym }).text, gym)

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (!wrong) save.mutate() }}>
      {!builtin && <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />}
      <label className="flex flex-col gap-2 text-base">
        Message
        <textarea ref={area} value={body} onChange={(e) => setBody(e.target.value)} maxLength={MAX_BODY} rows={5}
          className="w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-background p-4 text-base focus:border-foreground" />
      </label>
      <div role="group" aria-label="Add a field" className="flex flex-wrap gap-2">
        {PLACEHOLDERS.map((p) => <button key={p} type="button" onClick={() => insert(p)} className={btn('secondary', 'sm')}><Plus weight="bold" aria-hidden="true" />{FIELD[p].chip}</button>)}
      </div>
      {body.trim() && <Bubble text={sample} />}
      {body !== item.body && wrong && <p role="alert" className="text-base text-[var(--danger)]">{wrong}</p>}
      {save.isError && <p role="alert" className="text-base text-[var(--danger)]">{(save.error as { code?: string }).code === '23505' ? 'That name is taken.' : 'Couldn’t save. Try again.'}</p>}
      <button type="submit" disabled={!!wrong || save.isPending} className={btn('primary', 'cta', 'w-full')}>{save.isPending ? 'Saving…' : 'Save message'}</button>
      {item.saved && <button type="button" onClick={() => setAsking(true)} className={btn(builtin ? 'quiet' : 'danger', 'lg', 'mt-4')}>{builtin ? 'Use the original text' : 'Delete message'}</button>}
      <ConfirmSheet open={asking} title={builtin ? 'Go back to the original text?' : `Delete ${item.label}?`} body={builtin ? 'Your wording is removed.' : undefined}
        confirmLabel={builtin ? 'Use original' : 'Delete'} danger={!builtin} pending={remove.isPending} onConfirm={() => remove.mutate()} onClose={() => setAsking(false)} />
    </form>
  )
}

/** One person at a time: their message as WhatsApp shows it, the button that opens their chat, and the list to pick from. */
function Send({ item, people, everyone, owed, opened, onOpened }: { item: Item; people: DirectoryRow[]; everyone: DirectoryRow[]; owed: Map<string, number>; opened: Set<string>; onOpened: (key: string) => void }) {
  const gym = useGymName()
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<DirectoryRow | null>(null)
  const [to, setTo] = useState<'each' | 'group'>('each')
  const message = useRef<HTMLDivElement>(null)
  const key = (m: DirectoryRow) => `${item.id}:${m.user_id}`
  const canReach = people.filter((m) => normalizeIndianPhone(m.phone))
  const left = canReach.filter((m) => !opened.has(key(m)))
  const done = canReach.length - left.length
  // Nobody picked: the first person not messaged yet.
  const next = picked ?? left[0] ?? null
  const written = fill(item.body, {
    name: next?.full_name?.split(' ')[0], plan: next?.sub_plan, end_date: endDate(next?.sub_end ?? null), gym,
    amount: next && owed.has(next.user_id) ? formatINR(owed.get(next.user_id)!) : undefined,
  })
  const text = signed(written.text, gym)
  const group = groupText(item, gym)
  const typed = q.trim().toLowerCase()
  const rows = typed ? everyone.filter((m) => `${m.full_name ?? ''} ${m.phone ?? ''}`.toLowerCase().includes(typed)) : people
  const paged = usePaged(rows)
  const name = (m: DirectoryRow) => m.full_name ?? m.phone ?? 'Member'
  const first = (m: DirectoryRow) => name(m).split(' ')[0]
  const line = (m: DirectoryRow) =>
    !normalizeIndianPhone(m.phone) ? 'No phone number'
    : item.audience === 'owing' && owed.has(m.user_id) ? <span className="text-destructive">Owes {formatINR(owed.get(m.user_id)!)}</span>
    : item.audience === 'ending' && m.sub_end ? `Ends ${endDate(m.sub_end)}`
    : item.audience === 'expired' && m.sub_end ? `Ended ${endDate(m.sub_end)}` : (m.phone ?? '')
  const pick = (m: DirectoryRow) => {
    setPicked(m)
    // On a phone the message sits above the list: bring it back into view, so the change is seen.
    message.current?.scrollIntoView({ block: 'nearest' })
  }
  // Sent: on to the next person.
  const send = (m: DirectoryRow) => { openWhatsApp(waHref(m.phone, text)!); onOpened(key(m)); setPicked(left.find((x) => x.user_id !== m.user_id) ?? null) }
  // Only a message that fits everyone has the choice: who it goes to first, then exactly what they will read.
  const choice = group && <FilterTabs label="Send to" value={to} onChange={setTo} tabs={[{ id: 'each', label: 'One by one' }, { id: 'group', label: 'Group' }]} />
  if (group && to === 'group') return (
    <div className="flex max-w-xl flex-col gap-4">
      {choice}
      <Bubble text={group} />
      {/* No number: WhatsApp asks which chat or group. */}
      <button type="button" onClick={() => openWhatsApp(waShare(group))} className={btn('primary', 'cta', 'w-full')}>
        <WhatsappLogo weight="fill" aria-hidden="true" />Pick a group
      </button>
    </div>
  )
  return (
    <div className="flex flex-col gap-4">
    {choice}
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2 lg:items-start">
      <div ref={message} className="flex scroll-mt-4 flex-col gap-2 lg:sticky lg:top-0 lg:order-last">
        {next && <p role="status" className="text-base font-bold">To {name(next)}</p>}
        <Bubble text={next ? text : item.body} />
        {next && written.missing.length > 0 && <p role="alert" className="text-base text-[var(--danger)]">{first(next)} has no {written.missing.map((p) => FIELD[p].lacks).join(' or ')}.</p>}
        {next && (
          <button type="button" disabled={written.missing.length > 0} onClick={() => send(next)} className={btn('primary', 'cta', 'w-full')}>
            <WhatsappLogo weight="fill" aria-hidden="true" />Send to {first(next)}
          </button>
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
          {paged.rows.map((m) => {
            const was = opened.has(key(m))
            const phone = !!normalizeIndianPhone(m.phone)
            return <Row key={m.user_id} avatar={was ? <Avatar><Check size={24} weight="bold" aria-hidden="true" /></Avatar> : <Avatar name={m.full_name} />} title={name(m)} line={line(m)}
              status={next?.user_id === m.user_id ? { label: 'Picked', tone: 'info' } : was ? { label: 'Opened', tone: 'good' } : undefined} onClick={phone ? () => pick(m) : undefined} />
          })}
        </ul>
        {rows.length === 0 && <p className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4 text-base">{typed ? 'No one matches' : 'No one needs this message now'}</p>}
        <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
      </div>
    </div>
    </div>
  )
}
