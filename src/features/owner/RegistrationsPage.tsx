import { NoValue } from '@/components/shared/NoValue'
import { useState } from 'react'
import { Link, useLocation, Outlet } from 'react-router'
import { X } from '@phosphor-icons/react'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { Sheet } from '@/components/shared/Sheet'
import { buttonRow, Field } from '@/components/shared/Field'
import { btn, tagCls } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAuth } from '@/features/auth/AuthProvider'
import { shortDate } from '@/lib/short'
import { useCreateAccount, useDecideRegistration, useLinkFingerprintNow, useRegistrations } from './api'
import { useWide } from './MemberPanel'
import { ACCOUNT, FINGER, registrationState, useFingers, type Finger } from './registration-parts'
import { CELL, HEAD_ROW, TABLE_CARD } from './table-parts'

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

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
      {r.status === 'PENDING_REVIEW' && (
        <>
          {/* One way to approve, from here or from Invites: the one-screen page (details, plan, fingerprint, account, welcome card). */}
          <Link to={`${base}/registrations/${r.id}`} aria-label={`Approve ${r.full_name}`} className={btn('primary', 'sm')}>Approve</Link>
          <button type="button" aria-label={`Reject ${r.full_name}`} title="Reject" onClick={() => setRejecting(true)} className={btn('secondary', 'icon')}>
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
      {failed && <p role="alert" className="text-sm text-[var(--danger)]">That didn't work. Try again.</p>}
      <Sheet open={rejecting} onClose={() => setRejecting(false)} title={`Reject ${r.full_name}`}>
        <form
          className="flex flex-col gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            if (reason.trim().length >= 3) decide.mutate({ id: r.id, decision: 'REJECT', reason: reason.trim() }, { onSuccess: () => setRejecting(false) })
          }}
        >
          <Field label="Reason (the applicant is not told)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
          {decide.isError && <p role="alert" className="text-sm text-[var(--danger)]">That didn't work. Try again.</p>}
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
                <TableHead className="w-[24%]">Name</TableHead>
                <TableHead className="w-[9%]">Sent</TableHead>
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
                    <TableCell className={`${CELL} text-muted-foreground`}>{shortDate(r.submitted_at)}</TableCell>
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

export default function RegistrationsPage() {
  const query = useRegistrations()
  const fingerFor = useFingers()
  // Trainer applications are the owner's to decide; the front desk sees member registrations only.
  const isOwner = useAuth().roles.includes('OWNER')

  return (
    <>
      <PageHead title="Registrations" />
      <Outlet />
      <QueryList query={query} emptyTitle="No registration requests">
        {(all) => {
          const rows = isOwner ? all : all.filter((r) => r.registration_type === 'MEMBER')
          // Waiting requests first; everything already decided below them.
          const waiting = rows.filter((r) => r.status === 'PENDING_REVIEW')
          const done = rows.filter((r) => r.status !== 'PENDING_REVIEW')
          return (
            <div className="flex flex-col gap-6">
              <Requests title="To review" rows={waiting} fingerFor={fingerFor} empty="Nothing waiting" />
              {done.length > 0 && <Requests title="Done" rows={done} fingerFor={fingerFor} empty="" />}
            </div>
          )
        }}
      </QueryList>
    </>
  )
}
