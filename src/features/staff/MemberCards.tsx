import { CalendarCheck, IdentificationCard, Phone, Receipt, UserPlus, WhatsappLogo, type Icon } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { dialable } from '@/components/shared/ContactIcons'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { Sheet } from '@/components/shared/Sheet'
import { btn, tagCls, type Tone } from '@/components/shared/styles'
import { waHref } from '@/lib/contact'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { toast } from '@/lib/toast'
import { actionError } from './staff-api'
import { PickRow, type useSelection } from './AddToGroup'
import { useDues } from './billing-api'
import { useArchiveMember, useSetBlocked, type DirectoryRow } from './members-api'
import { WelcomeCard } from './WelcomeCard'
import { openNewBill, openRegister } from './windows'

const action = 'kit-row flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] text-xs font-bold'
const face = (I: Icon, label: string, colour?: string) => <><I size={24} weight="fill" color={colour} aria-hidden="true" /><span>{label}</span></>

/** The members list on a phone: one card a person with what the desk is asked for, and the five things done with a member
 *  one tap away. `owner` adds block and delete to the "..." menu. */
export function MemberCards({ rows, ids, state, message, selection, owner = false }: {
  rows: DirectoryRow[]
  ids: Map<string, number[]> | undefined
  /** Nothing for an ordinary active plan. */
  state: (m: DirectoryRow) => { label: string; tone: Tone } | null
  /** What WhatsApp opens with. */
  message: (m: DirectoryRow) => string
  selection: ReturnType<typeof useSelection>
  owner?: boolean
}) {
  const paged = usePaged(rows)
  const dues = useDues(null).data
  const owed = useMemo(() => {
    const by = new Map<string, number>()
    for (const d of dues ?? []) by.set(d.member_user_id, (by.get(d.member_user_id) ?? 0) + Number(d.balance))
    return by
  }, [dues])
  const block = useSetBlocked()
  const archive = useArchiveMember()
  const [card, setCard] = useState<string | null>(null)
  const [ask, setAsk] = useState<{ is: 'block' | 'delete'; m: DirectoryRow } | null>(null)
  const nameOf = (m: DirectoryRow) => m.full_name ?? m.email ?? 'Member'
  const failed = (e: unknown) => toast({ tone: 'info', title: actionError(e, 'That did not work. Try again.') })
  const noPhone = () => toast({ tone: 'info', title: 'No phone number saved' })
  const setBlocked = (m: DirectoryRow, blocked: boolean) => block.mutate({ id: m.user_id, blocked }, { onError: failed, onSuccess: () => toast({ tone: 'info', title: `${nameOf(m)} ${blocked ? 'blocked' : 'unblocked'}` }) })

  return (
    <div className="pb-16">
      <ul className="flex flex-col gap-2">
        {paged.rows.map((m) => {
          const name = nameOf(m)
          if (selection.selecting) return <PickRow key={m.user_id} name={name} line={m.sub_plan ?? 'No plan'} on={selection.picked.has(m.user_id)} onChange={(v) => selection.pick([m.user_id], v)} />
          const num = dialable(m.phone)
          const wa = waHref(m.phone, message(m))
          const due = owed.get(m.user_id) ?? 0
          const pill = state(m)
          const blocked = m.member_class === 'BLOCKED'
          const fact = (label: string, value: string, bad = false) => (
            <div className="min-w-0"><dt className="kit-note text-sm leading-5">{label}</dt><dd className={`break-words text-base font-bold leading-6 tabular-nums ${bad ? 'text-[var(--danger)]' : ''}`}>{value}</dd></div>
          )
          return (
            <li key={m.user_id} className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4">
              <div className="flex gap-4">
                <Link to={m.user_id} aria-hidden="true" tabIndex={-1} className="self-start [&>.avatar]:size-16 [&>.avatar]:text-2xl"><Avatar name={name} path={m.avatar_path} /></Link>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-2">
                    <Link to={m.user_id} className="min-w-0 flex-1 py-2 text-lg font-extrabold leading-6">
                      <span className="line-clamp-2 break-words">{name}</span>
                      {pill && <span className={`${tagCls(pill.tone)} mt-1`}>{pill.label}</span>}
                    </Link>
                    <div className="-mr-2 -mt-1">
                      <RowMenu label={`Actions for ${name}`}>
                        {(close) => (
                          <>
                            <MenuItem onClick={() => { close(); selection.toggle(); selection.pick([m.user_id], true) }}>Add to a group</MenuItem>
                            {owner && <MenuItem onClick={() => { close(); if (blocked) setBlocked(m, false); else setAsk({ is: 'block', m }) }}>{blocked ? 'Unblock' : 'Block'}</MenuItem>}
                            {owner && <MenuItem danger onClick={() => { close(); setAsk({ is: 'delete', m }) }}>Delete member</MenuItem>}
                          </>
                        )}
                      </RowMenu>
                    </div>
                  </div>
                  <dl className="grid grid-cols-[3fr_2fr] gap-2">
                    {fact('Mobile', m.phone?.replace(/^\+91\s*/, '') ?? 'Not saved')}
                    {fact('ID', ids?.get(m.user_id)?.join(', ') ?? 'None')}
                    {fact('Plan ends', m.sub_end ? shortDate(m.sub_end) : 'No plan')}
                    {fact('Due', dues ? formatINR(due) : '…', due > 0)}
                  </dl>
                </div>
              </div>
              <div role="group" aria-label={`Quick actions for ${name}`} className="-mx-2 mt-2 grid grid-cols-5">
                <button type="button" onClick={() => setCard(m.user_id)} className={action}>{face(IdentificationCard, 'ID card')}</button>
                {num ? <a href={`tel:${num}`} className={action}>{face(Phone, 'Call')}</a> : <button type="button" onClick={noPhone} className={action}>{face(Phone, 'Call')}</button>}
                {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className={action}>{face(WhatsappLogo, 'WhatsApp', '#25D366')}</a> : <button type="button" onClick={noPhone} className={action}>{face(WhatsappLogo, 'WhatsApp', '#25D366')}</button>}
                <Link to={`${m.user_id}?tab=visits`} className={action}>{face(CalendarCheck, 'Visits')}</Link>
                <button type="button" onClick={() => openNewBill(m.user_id)} className={action}>{face(Receipt, 'Renew')}</button>
              </div>
            </li>
          )
        })}
        {rows.length === 0 && <li className="kit-tone-ink kit-card kit-note rounded-[var(--radius-md)] p-4 text-base">No one matches</li>}
      </ul>
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
      {!selection.selecting && (
        <button type="button" onClick={() => openRegister('MEMBER')} className={btn('primary', 'lg', 'fixed bottom-[calc(max(env(safe-area-inset-bottom),1rem)+5rem)] right-4 z-30 shadow-lg shadow-black/40 max-[350px]:bottom-[calc(max(env(safe-area-inset-bottom),1rem)+9rem)]')}>
          <UserPlus weight="fill" aria-hidden="true" />Add member
        </button>
      )}
      <Sheet open={!!card} onClose={() => setCard(null)} title="Member card">{card && <WelcomeCard memberId={card} />}</Sheet>
      <ConfirmSheet
        open={!!ask} danger pending={block.isPending || archive.isPending} onClose={() => setAsk(null)}
        title={ask ? `${ask.is === 'block' ? 'Block' : 'Delete'} ${nameOf(ask.m)}?` : ''}
        body={ask?.is === 'block' ? 'They can’t log in or enter until you unblock them.' : 'They can’t log in. You can restore them from Deleted members.'}
        confirmLabel={ask?.is === 'block' ? 'Block' : 'Delete member'}
        onConfirm={() => {
          if (!ask) return
          if (ask.is === 'block') setBlocked(ask.m, true)
          else archive.mutate({ id: ask.m.user_id, reason: '' }, { onError: failed, onSuccess: () => toast({ tone: 'info', title: `${nameOf(ask.m)} deleted` }) })
          setAsk(null)
        }}
      />
    </div>
  )
}
