import { NoValue } from '@/components/shared/NoValue'
import { useState } from 'react'
import { Link, useLocation, useSearchParams, Outlet } from 'react-router'
import { Barbell, Fingerprint, UserPlus, WhatsappLogo, X } from '@phosphor-icons/react'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { Sheet } from '@/components/shared/Sheet'
import { buttonRow, Field } from '@/components/shared/Field'
import { btn, tagCls } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { QuickTile } from '@/components/shared/QuickTile'
import { SearchField, STICKY_PAGE, STICKY_PC } from '@/components/shared/SearchField'
import { TONE } from '@/components/shared/StatTile'
import { useGymProfile } from '@/features/public/api'
import { useWaiting } from '@/features/staff/useWaiting'
import { registrationText } from '@/features/staff/comms/wa-text'
import { InviteList } from '@/features/staff/invite'
import { waHref } from '@/lib/contact'
import { useRealtimeInvalidate } from '@/lib/supabase/realtime'
import { shortDate } from '@/lib/short'
import { useCreateAccount, useDecideRegistration, useLinkFingerprintNow, useRegistrations } from './api'
import { FingerQueue } from './FingerQueue'
import { useWide } from './MemberPanel'
import { ACCOUNT, FINGER, registrationState, useFingers, type Finger } from './registration-parts'
import { CELL, HEAD_ROW, TABLE_CARD } from './table-parts'
import { openRegister } from '@/features/staff/windows'

type Reg = NonNullable<ReturnType<typeof useRegistrations>['data']>[number]

/** What happened so far, or what is being waited on. */
const detailOf = (r: Reg, finger?: Finger) => [
  finger && (FINGER[finger.status] ?? finger.status),
  r.status === 'APPROVED' && (ACCOUNT[r.provisioning_status] ?? r.provisioning_status),
  r.status === 'REJECTED' && r.rejection_reason,
].filter(Boolean).join(' · ')

/** The row's one step: approve or reject while it waits; retry the account or link the finger when the automatic step failed. */
function Actions({ r, finger }: { r: Reg; finger?: Finger }) {
  const decide = useDecideRegistration()
  const createAccount = useCreateAccount()
  const link = useLinkFingerprintNow()
  const base = useLocation().pathname.startsWith('/reception') ? '/reception' : '/owner'
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const failed = createAccount.isError || link.isError
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const wa = waHref(r.phone, registrationText(r.status, r.full_name, gym))

  return (
    <div className="flex shrink-0 items-center justify-end gap-2">
      {wa && <a href={wa} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${r.full_name}`} className="kit-press grid size-11 shrink-0 place-items-center rounded-full hover:bg-foreground/10 max-lg:hidden"><WhatsappLogo size={28} weight="fill" aria-hidden="true" /></a>}
      {r.status === 'PENDING_REVIEW' && (
        <>
          {/* One way to approve, from here or from Invites: the one-screen page (details, plan, fingerprint, account, welcome card). */}
          <Link to={`${base}/registrations/${r.id}`} aria-label={`Approve ${r.full_name}`} className={btn('primary', 'sm')}>Approve</Link>
          <button type="button" aria-label={`Reject ${r.full_name}`} onClick={() => setRejecting(true)} className={btn('secondary', 'icon')}>
            <X weight="bold" aria-hidden="true" />
          </button>
        </>
      )}
      {r.status === 'APPROVED' && r.provisioning_status === 'FAILED' && (
        // The account is created automatically when the reader saves the fingerprint. Staff only step in when that failed.
        <button type="button" disabled={createAccount.isPending} onClick={() => createAccount.mutate(r.id)} className={btn('primary', 'sm')}>
          {createAccount.isPending ? <><Spinner />Creating…</> : 'Retry account'}
        </button>
      )}
      {r.status === 'APPROVED' && r.provisioning_status === 'COMPLETED' && finger?.old && finger.status === 'ENROLLED' && (
        <button type="button" disabled={link.isPending} onClick={() => link.mutate(r.invitation_id)} className={btn('secondary', 'sm')}>
          {link.isPending ? <><Spinner />Linking…</> : 'Link fingerprint'}
        </button>
      )}
      {failed && <p role="alert" className="text-base text-[var(--danger)]">That didn't work. Try again.</p>}
      <Sheet open={rejecting} onClose={() => setRejecting(false)} title={`Reject ${r.full_name}`}>
        <form
          className="flex flex-col gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            if (reason.trim().length >= 3) decide.mutate({ id: r.id, decision: 'REJECT', reason: reason.trim() }, { onSuccess: () => setRejecting(false) })
          }}
        >
          <Field label="Reason (the applicant is not told)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
          {decide.isError && <p role="alert" className="text-base text-[var(--danger)]">That didn't work. Try again.</p>}
          <div className={buttonRow}>
            <button type="submit" disabled={decide.isPending || reason.trim().length < 3} className={btn('dangerSolid', 'lg')}>
              {decide.isPending ? <><Spinner />Rejecting…</> : 'Reject'}
            </button>
            <button type="button" onClick={() => setRejecting(false)} className={btn('secondary', 'lg')}>Cancel</button>
          </div>
        </form>
      </Sheet>
    </div>
  )
}

/** One group of requests: a table on PC, rows on phones. */
function Requests({ title, rows, fingerFor, empty }: { title: string; rows: Reg[]; fingerFor: (r: Reg) => Finger | undefined; empty: string }) {
  const wide = useWide()
  const paged = usePaged(rows)
  const pager = <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
  const kind = (r: Reg) => (r.registration_type === 'TRAINER' ? 'Trainer' : null)

  if (!wide) {
    return (
      <div>
        <RowGroup title={title} count={rows.length} empty={empty}>
          {paged.rows.map((r) => {
            const finger = fingerFor(r)
            const step = r.status === 'PENDING_REVIEW' || (r.status === 'APPROVED' && (r.provisioning_status === 'FAILED' || (finger?.old && finger.status === 'ENROLLED')))
            const line = [kind(r), finger?.fingerprint_id != null ? `ID ${finger.fingerprint_id}` : shortDate(r.submitted_at), r.status === 'REJECTED' ? r.rejection_reason : null].filter(Boolean).join(' · ')
            // A waiting row has its buttons beside the name. A later step (retry, link) takes a line of its own, so the name keeps the width.
            if (step && r.status !== 'PENDING_REVIEW') {
              return (
                <li key={r.id} className="kit-tone-ink kit-card flex flex-col rounded-[var(--radius-md)] pb-3">
                  <ul><Row to={r.id} title={r.full_name} line={line} status={registrationState(r, finger)} /></ul>
                  <div className="flex justify-end px-4"><Actions r={r} finger={finger} /></div>
                </li>
              )
            }
            return (
              <Row key={r.id} to={r.id} title={r.full_name} line={line}
                status={step ? undefined : registrationState(r, finger)}
                menu={step ? <Actions r={r} finger={finger} /> : undefined} />
            )
          })}
        </RowGroup>
        {pager}
      </div>
    )
  }
  return (
    <section aria-label={title}>
      <h2 className="flex min-h-12 items-center text-lg font-extrabold">{title}<span className="kit-note ml-2 tabular-nums">{rows.length}</span></h2>
      {rows.length === 0 ? <p className="kit-tone-ink kit-card kit-note mt-2 rounded-[var(--radius-md)] p-4 text-base">{empty}</p> : (
        <div className={`${TABLE_CARD} mt-2`}>
          <Table className="table-fixed">
            <TableHeader>
              <TableRow className={`${HEAD_ROW} hover:bg-transparent`}>
                <TableHead className="w-[32%] xl:w-[24%]">Name</TableHead>
                <TableHead className="w-24 max-xl:hidden">Sent</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead className="w-[12%]">Status</TableHead>
                <TableHead className="w-56"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.rows.map((r) => {
                const finger = fingerFor(r)
                const state = registrationState(r, finger)
                const detail = [kind(r), finger?.fingerprint_id != null ? `ID ${finger.fingerprint_id}` : null, detailOf(r, finger) || r.email].filter(Boolean).join(' · ')
                return (
                  <TableRow key={r.id} className="group/row">
                    <TableCell className={CELL}>
                      <Link to={r.id} className="flex min-h-11 min-w-0 items-center gap-3"><Avatar name={r.full_name} /><b className="truncate font-semibold">{r.full_name}</b></Link>
                    </TableCell>
                    <TableCell className={`${CELL} whitespace-nowrap text-muted-foreground max-xl:hidden`}>{shortDate(r.submitted_at)}</TableCell>
                    <TableCell className={`${CELL} truncate text-muted-foreground`} title={detail}>{detail || <NoValue />}</TableCell>
                    <TableCell className={CELL}><span className={tagCls(state.tone)}>{state.label}</span></TableCell>
                    <TableCell className={CELL}><Actions r={r} finger={finger} /></TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {pager}
    </section>
  )
}

const TABS = [{ id: 'review', label: 'Review' }, { id: 'fingers', label: 'Fingers' }, { id: 'done', label: 'Done' }, { id: 'links', label: 'Links' }] as const
type Tab = (typeof TABS)[number]['id']

/** Getting people in: make a link, they fill in the form on their own phone, then approve what comes back here. */
export default function RegistrationsPage() {
  const query = useRegistrations()
  const wide = useWide()
  const fingerFor = useFingers()
  // Trainer applications are the owner's to decide; the front desk sees member registrations only.
  const isOwner = useLocation().pathname.startsWith('/owner')
  // In the address, so the desk's Fingerprints tile and a refresh open the same list.
  const [params, setParams] = useSearchParams()
  const tab: Tab = TABS.find((t) => t.id === params.get('tab'))?.id ?? 'review'
  const setTab = (t: Tab) => setParams(t === 'review' ? {} : { tab: t }, { replace: true })
  const [q, setQ] = useState('')
  useRealtimeInvalidate({ table: 'registration_requests', queryKey: ['owner', 'invitations'] })

  const all = (query.data ?? []).filter((r) => isOwner || r.registration_type === 'MEMBER')
  // The same counts as the menu's number, so the tabs add up to it. Links are only for sending: nothing waits there.
  const counts = useWaiting()
  const needs: Partial<Record<Tab, number>> = { review: counts?.registrations, fingers: counts?.fingerprints, done: counts?.failed }
  const needle = q.trim().toLowerCase()
  const found = all.filter((r) => `${r.full_name} ${r.email ?? ''} ${r.phone ?? ''}`.toLowerCase().includes(needle))
  const waiting = found.filter((r) => r.status === 'PENDING_REVIEW')
  const done = found.filter((r) => r.status !== 'PENDING_REVIEW')
  const tabs = <FilterTabs<Tab> label="Show" value={tab} onChange={setTab} tabs={TABS.map((t) => ({ ...t, waiting: needs[t.id] }))} />
  return (
    <>
      <PageHead title="Registrations" tabs={wide ? tabs : undefined} />
      <Outlet />
      {/* Not a nav: the layout keeps room for the bell beside a page's first nav, which is its row of tabs. */}
      <div role="group" aria-label="Add someone" className="mb-6 grid grid-cols-2 gap-[var(--tile-gap)]">
        <QuickTile onClick={() => openRegister('MEMBER')} label="New member" icon={UserPlus} tone={TONE.refOrange} />
        {isOwner
          ? <QuickTile onClick={() => openRegister('TRAINER')} label="New trainer" icon={Barbell} tone={TONE.refLilac} />
          : <QuickTile to="/reception/fingerprints" label="Readers" icon={Fingerprint} tone={TONE.refLilac} />}
      </div>
      <div className={`max-lg:contents ${STICKY_PC} lg:mb-2 lg:flex lg:items-center lg:gap-2`}>
        {tab !== 'links' && <div className={`${STICKY_PAGE} -mt-2 lg:contents`}><SearchField value={q} onChange={setQ} label={tab === 'fingers' ? 'Search name or ID' : 'Search name, phone or email'} className="min-w-0 lg:w-80" /></div>}
        {/* Four tabs stay on one line: the smallest phones give up the space around the words. */}
        {!wide && <div className="mb-4 max-sm:[&_[role=tablist]]:flex-nowrap max-[359px]:[&_[role=tab]]:px-0 max-[359px]:[&_[role=tab]>.rounded-full]:min-w-5 max-[359px]:[&_[role=tab]>.rounded-full]:px-1">{tabs}</div>}
      </div>
      {tab === 'links' ? <InviteList /> : tab === 'fingers' ? <FingerQueue search={q} /> : (
        <QueryList query={query} emptyTitle="No registrations yet">
          {() => tab === 'review'
            ? <Requests key="review" title="To review" rows={waiting} fingerFor={fingerFor} empty={needle ? 'No one matches that search' : 'Nothing waiting'} />
            : <Requests key="done" title="Done" rows={done} fingerFor={fingerFor} empty={needle ? 'No one matches that search' : 'Nothing done yet'} />}
        </QueryList>
      )}
    </>
  )
}
