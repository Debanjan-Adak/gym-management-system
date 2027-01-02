import { CalendarCheck, IdentificationCard, Phone, Prohibit, Receipt, UserPlus, WhatsappLogo } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { dialable } from '@/components/shared/ContactIcons'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { Sheet } from '@/components/shared/Sheet'
import { btn, tagCls } from '@/components/shared/styles'
import { waHref, localPhone } from '@/lib/contact'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { toast } from '@/lib/toast'
import { QuickAction } from './QuickAction'
import { actionError } from './staff-api'
import { PickRow, type useSelection } from './AddToGroup'
import { useDues } from './billing-api'
import { useArchiveMember, useSetBlocked, type DirectoryRow } from './members-api'
import { WelcomeCard } from './WelcomeCard'
import { openNewBill, openRegister } from './windows'
import { todayIst } from '../owner/ist'
import { memberMessage, memberState } from './member-state'

/** The members list on a phone: one card a person with what the desk is asked for, and what is done with a member one
 *  tap away. `owner` adds blocking, and delete to the "..." menu. */
export function MemberCards({ rows, ids, inside, gym, selection, owner = false }: {
  rows: DirectoryRow[]
  ids: Map<string, number[]> | undefined
  /** Who is in the gym now. */
  inside: Set<string>
  gym: string
  selection: ReturnType<typeof useSelection>
  owner?: boolean
}) {
  const paged = usePaged(rows)
  const today = todayIst()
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
  const failed = (e: unknown) => toast({ tone: 'bad', title: actionError(e, 'That did not work. Try again.') })
  const noPhone = () => toast({ tone: 'info', title: 'No phone number saved' })
  const setBlocked = (m: DirectoryRow, blocked: boolean) => block.mutate({ id: m.user_id, blocked }, { onError: failed, onSuccess: () => toast({ tone: 'done', title: `${nameOf(m)} ${blocked ? 'blocked' : 'unblocked'}` }) })

  return (
    <div className="pb-16">
      <ul className="flex flex-col gap-3">
        {paged.rows.map((m) => {
          const name = nameOf(m)
          if (selection.selecting) return <PickRow key={m.user_id} name={name} line={m.sub_plan ?? 'No plan'} on={selection.picked.has(m.user_id)} onChange={(v) => selection.pick([m.user_id], v)} />
          const num = dialable(m.phone)
          const wa = waHref(m.phone, memberMessage(m, gym))
          const due = owed.get(m.user_id) ?? 0
          const pill = memberState(m, inside.has(m.user_id), today)
          const blocked = m.member_class === 'BLOCKED'
          const fact = (label: string, value: string, tone = '') => (
            <div className="min-w-0"><dt className="kit-note text-sm leading-5">{label}</dt><dd className={`break-words text-base font-bold leading-6 tabular-nums ${tone}`}>{value}</dd></div>
          )
          return (
            <li key={m.user_id} className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4">
              <div className="flex gap-4 max-[359px]:gap-3">
                <Link to={m.user_id} aria-hidden="true" tabIndex={-1} className="self-start [&>.avatar]:size-20 [&>.avatar]:text-3xl max-[359px]:[&>.avatar]:size-12 max-[359px]:[&>.avatar]:text-base"><Avatar name={name} path={m.avatar_path} /></Link>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-2">
                    <Link to={m.user_id} className="min-h-11 min-w-0 flex-1 text-xl font-extrabold leading-7">
                      <span className="line-clamp-2 break-words">{name}</span>
                      {pill && <span className={`${tagCls(pill.tone)} mt-1`}>{pill.label}</span>}
                    </Link>
                    <div className="-mr-3 -mt-2">
                      <RowMenu label={`Actions for ${name}`}>
                        {(close) => (
                          <>
                            <MenuItem onClick={() => { close(); selection.toggle(); selection.pick([m.user_id], true) }}>Add to a group</MenuItem>
                            {owner && <MenuItem danger onClick={() => { close(); setAsk({ is: 'delete', m }) }}>Delete member</MenuItem>}
                          </>
                        )}
                      </RowMenu>
                    </div>
                  </div>
                  <dl className="mt-2 grid grid-cols-[2fr_3fr] gap-x-2 gap-y-3 max-[359px]:grid-cols-[minmax(0,1fr)_auto]">
                    {fact('ID', ids?.get(m.user_id)?.join(', ') ?? 'None')}
                    {fact('Mobile', m.phone ? localPhone(m.phone) : 'Not saved')}
                    {fact('Plan ends', m.sub_end ? shortDate(m.sub_end) : 'No plan', m.member_class === 'ACTIVE' ? 'text-[var(--success)]' : m.sub_end ? 'text-[var(--danger)]' : '')}
                    {fact('Due', dues ? formatINR(due) : '…', due > 0 ? 'text-[var(--danger)]' : 'money')}
                  </dl>
                </div>
              </div>
              <div role="group" aria-label={`Quick actions for ${name}`} className="-mx-2 -mb-2 mt-4 flex justify-between border-t border-[var(--border-strong)] pt-2 max-[359px]:grid max-[359px]:grid-cols-3">
                <QuickAction label="ID card" Icon={IdentificationCard} onClick={() => setCard(m.user_id)} />
                <QuickAction label="Call" Icon={Phone} href={num ? `tel:${num}` : undefined} onClick={noPhone} />
                <QuickAction label="WhatsApp" Icon={WhatsappLogo} colour="#25D366" href={wa ?? undefined} onClick={noPhone} />
                <QuickAction label="Visits" Icon={CalendarCheck} to={`${m.user_id}?tab=visits`} />
                <QuickAction label="Renew" Icon={Receipt} onClick={() => openNewBill(m.user_id)} />
                {owner && <QuickAction label={blocked ? 'Unblock' : 'Block'} Icon={Prohibit} colour={blocked ? undefined : 'var(--danger)'} onClick={() => { if (blocked) setBlocked(m, false); else setAsk({ is: 'block', m }) }} />}
              </div>
            </li>
          )
        })}
        {rows.length === 0 && <li className="kit-tone-ink kit-card kit-note rounded-[var(--radius-md)] p-4 text-base">No one matches</li>}
      </ul>
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
      {!selection.selecting && (
        <button type="button" data-guide="add-member" data-floating onClick={() => openRegister('MEMBER')} className={btn('primary', 'lg', 'fixed bottom-[calc(max(env(safe-area-inset-bottom),min(1rem,16px))+min(5.5rem,88px))] right-[min(1rem,16px)] z-30 !h-[min(3rem,56px)] !px-[min(1.5rem,24px)] !text-[length:min(1rem,22px)] shadow-lg shadow-black/40')}>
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
          else archive.mutate({ id: ask.m.user_id, reason: '' }, { onError: failed, onSuccess: () => toast({ tone: 'done', title: `${nameOf(ask.m)} deleted` }) })
          setAsk(null)
        }}
      />
    </div>
  )
}
