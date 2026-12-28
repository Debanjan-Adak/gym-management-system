import { DotsSixVertical, Fingerprint, Plus } from '@phosphor-icons/react'
import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { RowGroup } from '@/components/kit'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { buttonRow, primaryBtn, SelectField } from '@/components/shared/Field'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { Sheet } from '@/components/shared/Sheet'
import { btn, tagCls } from '@/components/shared/styles'
import { Unavailable } from '@/components/shared/Unavailable'
import { Spinner } from '@/components/ui/spinner'
import { useCreateAccount, useDirectory, useMembers, useRegistrationFingerprints, useStaff } from './api'
import { useCancelEnrollment, useEnqueueMember, useEnrollmentQueue, useMoveEnrollment } from './devices-api'
import { savedNeed, serverMessage, splitQueue } from './finger-queue'

/** One card, one line a person. */
const LIST = 'kit-tone-ink kit-card divide-y divide-foreground/10 rounded-[var(--radius-md)]'
const LINE = 'relative flex min-h-12 items-center gap-2 pr-1'

/** `stack` puts the ID under the name on a phone, where a button takes the room beside it. */
function Who({ name, id, stack }: { name: string; id: number | null; stack?: boolean }) {
  return (
    <p className={`flex min-w-0 flex-1 gap-x-2 text-base ${stack ? 'max-sm:flex-col max-sm:py-1 max-sm:leading-5 sm:items-baseline' : 'items-baseline'}`}>
      <span className="truncate font-bold">{name}</span>
      <span className="kit-note shrink-0 tabular-nums">{id ? `ID ${id}` : 'New'}</span>
    </p>
  )
}

/** Saved fingers shown before "Show all". */
const FEW = 7

type Drag = { id: string; ids: string[]; tops: number[]; h: number; from: number; to: number; dy: number; settling: boolean; still: boolean }

/** Fingers still to be read, and saved ones that miss an account or a link. `search` narrows both lists. */
export function FingerQueue({ search = '' }: { search?: string }) {
  const queue = useEnrollmentQueue()
  const cancel = useCancelEnrollment()
  const enqueue = useEnqueueMember()
  const move = useMoveEnrollment()
  const qc = useQueryClient()
  const [drag, setDrag] = useState<Drag | null>(null)
  const gesture = useRef({ y: 0, scroll: 0 })
  const members = useMembers()
  const staff = useStaff()
  const directory = useDirectory()
  const [adding, setAdding] = useState(false)
  const [allSaved, setAllSaved] = useState(false)
  const [person, setPerson] = useState('')
  const [dropQ, setDropQ] = useState<{ id: string; name: string } | null>(null)

  const queuedIds = new Set((queue.data ?? []).map((q) => q.member_user_id).filter(Boolean))
  const people = [
    ...(members.data ?? []).filter((m) => m.status === 'ACTIVE').map((m) => m.user_id),
    ...(staff.data ?? []).filter((s) => s.role === 'TRAINER' && s.status === 'ACTIVE').map((s) => s.user_id),
  ].filter((id, i, all) => all.indexOf(id) === i && !queuedIds.has(id))
  const nameOf = (id: string) => directory.data?.get(id)?.full_name ?? directory.data?.get(id)?.email ?? 'Member'

  if (queue.isPending) return <RowGroup title="Waiting" loading skeletonRows={3} />
  if (queue.isLoadingError) return <Unavailable error={queue.error} onRetry={() => void queue.refetch()} />
  const rows = queue.data
  const found = search.trim().toLowerCase()
  const { waiting, saved: unsorted } = splitQueue(rows.filter((r) => `${r.display_name} ${r.fingerprint_id ?? ''}`.toLowerCase().includes(found)))
  const saved = [...unsorted].sort((a, b) => (a.fingerprint_id ?? 0) - (b.fingerprint_id ?? 0))
  const movable = (status: string) => status === 'QUEUED'
  const group = (status: string) => rows.filter((r) => r.status === status)
  const rank = (q: (typeof rows)[number]) => group(q.status).findIndex((r) => r.id === q.id) + 1
  const groupSize = (q: (typeof rows)[number]) => group(q.status).length

  // Pick a row up by its grip: it lifts, follows the pointer, the others slide out of its way, and it settles into the gap.
  const pickUp = (e: React.PointerEvent<HTMLButtonElement>, q: (typeof rows)[number]) => {
    if (e.button !== 0 || drag) return
    const ids = group(q.status).map((r) => r.id).filter((id) => document.querySelector(`[data-queue-row="${id}"]`))
    const boxes = ids.map((id) => document.querySelector(`[data-queue-row="${id}"]`)!.getBoundingClientRect())
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* no live pointer to capture (a pen or a test): the move still arrives */ }
    gesture.current = { y: e.clientY, scroll: window.scrollY }
    const from = ids.indexOf(q.id)
    setDrag({ id: q.id, ids, tops: boxes.map((b) => b.top + window.scrollY), h: boxes[from].height, from, to: from, dy: 0, settling: false, still: window.matchMedia('(prefers-reduced-motion: reduce)').matches })
  }
  const carry = (e: React.PointerEvent) => {
    if (!drag || drag.settling) return
    const dy = e.clientY - gesture.current.y + (window.scrollY - gesture.current.scroll)
    const centre = drag.tops[drag.from] + drag.h / 2 + dy
    const to = drag.ids.reduce((n, _id, k) => (k !== drag.from && drag.tops[k] + drag.h / 2 < centre ? n + 1 : n), 0)
    setDrag({ ...drag, dy, to })
  }
  const putDown = () => {
    if (!drag || drag.settling) return
    const settled = { ...drag, settling: true, dy: drag.tops[drag.to] - drag.tops[drag.from] }
    setDrag(settled)
    window.setTimeout(() => {
      if (settled.to !== settled.from) {
        // Show the new order at once (the rows are already sitting there), then tell the database.
        qc.setQueryData(['owner', 'enrollment-queue'], (old: typeof rows | undefined) => {
          if (!old) return old
          const order = settled.ids.slice()
          order.splice(settled.from, 1)
          order.splice(settled.to, 0, settled.id)
          const slots = old.map((r, i) => (settled.ids.includes(r.id) ? i : -1)).filter((i) => i >= 0)
          const next = old.slice()
          slots.forEach((slot, k) => { next[slot] = old.find((r) => r.id === order[k])! })
          let n = 0
          return next.map((r) => (r.status === 'QUEUED' ? { ...r, queue_position: ++n } : r))
        })
        move.mutate({ id: settled.id, position: settled.to + 1 }, { onError: () => qc.invalidateQueries({ queryKey: ['owner', 'enrollment-queue'] }) })
      }
      setDrag(null)
    }, settled.still ? 0 : 220)
  }
  // Where a row sits while someone is being carried: the others slide one slot out of the way.
  const rowStyle = (id: string): React.CSSProperties => {
    if (!drag) return {}
    const ease = 'cubic-bezier(0.16, 1, 0.3, 1)'
    if (id === drag.id) {
      return {
        translate: `0 ${drag.dy}px`, scale: drag.settling || drag.still ? 1 : 1.025, zIndex: 20,
        boxShadow: drag.settling ? 'none' : '0 14px 28px rgb(0 0 0 / 0.5), 0 3px 8px rgb(0 0 0 / 0.4)',
        transition: drag.still ? 'none' : drag.settling ? `translate 200ms ${ease}, scale 200ms ${ease}, box-shadow 200ms ${ease}` : `scale 160ms ${ease}, box-shadow 160ms ${ease}`,
      }
    }
    const gi = drag.ids.indexOf(id)
    if (gi < 0) return {}
    let shift = 0
    if (drag.from < drag.to && gi > drag.from && gi <= drag.to) shift = drag.tops[gi - 1] - drag.tops[gi]
    if (drag.from > drag.to && gi >= drag.to && gi < drag.from) shift = drag.tops[gi + 1] - drag.tops[gi]
    return { translate: `0 ${shift}px`, transition: drag.still ? 'none' : `translate 220ms ${ease}` }
  }
  return (
    <div className="min-w-0">
      <ConfirmSheet open={!!dropQ} title={`Take ${dropQ?.name ?? ''} off the list?`} confirmLabel="Take off the list" danger pending={cancel.isPending} onConfirm={() => { if (dropQ) cancel.mutate(dropQ.id); setDropQ(null) }} onClose={() => setDropQ(null)} />
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add to the queue">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (person) enqueue.mutate(person, { onSuccess: () => { setPerson(''); setAdding(false) } })
          }}
        >
          <SelectField label="Member (new or lost fingerprint)" value={person} onChange={(e) => setPerson(e.target.value)}>
            <option value="">Choose…</option>
            {people.map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}
          </SelectField>
          <p className="text-base text-muted-foreground">Press REGISTER on the reader for the next person.</p>
          {enqueue.isError && <p role="alert" className="text-base text-[var(--danger)]">{serverMessage(enqueue.error, "Couldn't add. Try again.")}</p>}
          <div className={buttonRow}>
            <button type="submit" disabled={!person || enqueue.isPending} className={primaryBtn}>{enqueue.isPending ? <><Spinner />Adding…</> : 'Add to list'}</button>
            <button type="button" onClick={() => setAdding(false)} className={btn('quiet', 'lg')}>Cancel</button>
          </div>
        </form>
      </Sheet>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start lg:gap-4">
        <section aria-labelledby="finger-waiting">
          <div className="mb-2 flex min-h-12 items-center justify-between gap-2">
            <h2 id="finger-waiting" className="text-lg font-extrabold">Waiting<span className="kit-note ml-2 tabular-nums">{waiting.length}</span></h2>
            <button type="button" onClick={() => setAdding(true)} className={btn('primary', 'md')}><Plus weight="bold" aria-hidden="true" />Add</button>
          </div>
          {waiting.length === 0 ? <p className={`${LIST} p-4 text-base`}>{found ? 'No one matches that search' : 'Nobody is waiting'}</p> : (
            <ul className={LIST}>
              {waiting.map((q) => (
                <li key={q.id} data-queue-row={q.id} style={rowStyle(q.id)} className={`${LINE} ${drag?.id === q.id ? 'z-20 rounded-[var(--radius-md)] bg-[var(--surface-2)]' : ''}`}>
                  {movable(q.status) ? (
                    <button
                      type="button"
                      aria-label={`Drag ${q.display_name} to move them`}
                      onPointerDown={(e) => pickUp(e, q)}
                      onPointerMove={carry}
                      onPointerUp={putDown}
                      onPointerCancel={putDown}
                      className={`grid size-11 shrink-0 touch-none select-none place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/10 ${drag?.id === q.id ? 'cursor-grabbing text-foreground' : 'cursor-grab'}`}
                    >
                      <DotsSixVertical size={20} weight="bold" aria-hidden="true" />
                    </button>
                  ) : <Fingerprint size={20} weight="fill" aria-hidden="true" className="w-11 shrink-0" />}
                  <Who name={q.display_name} id={q.fingerprint_id} />
                  {q.status === 'CLAIMED' && <span className={tagCls('info')}>At reader</span>}
                  <RowMenu label={`More for ${q.display_name}`} note={q.status !== 'QUEUED' && q.device_name ? q.device_name : undefined}>
                    {(close) => (
                      <>
                        {movable(q.status) && (
                          <>
                            {rank(q) > 1 && <MenuItem onClick={() => { close(); move.mutate({ id: q.id, position: 1 }) }}>Move to the top</MenuItem>}
                            {rank(q) > 1 && <MenuItem onClick={() => { close(); move.mutate({ id: q.id, position: rank(q) - 1 }) }}>Move up one</MenuItem>}
                            {rank(q) < groupSize(q) && <MenuItem onClick={() => { close(); move.mutate({ id: q.id, position: rank(q) + 1 }) }}>Move down one</MenuItem>}
                            {rank(q) < groupSize(q) && <MenuItem onClick={() => { close(); move.mutate({ id: q.id, position: 999 }) }}>Move to the bottom</MenuItem>}
                          </>
                        )}
                        <MenuItem danger disabled={cancel.isPending} onClick={() => { close(); setDropQ({ id: q.id, name: q.display_name }) }}>
                          Take off the list
                        </MenuItem>
                      </>
                    )}
                  </RowMenu>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="finger-saved">
          <h2 id="finger-saved" className="mb-2 flex min-h-12 items-center text-lg font-extrabold">Saved<span className="kit-note ml-2 tabular-nums">{saved.length}</span></h2>
          {saved.length === 0 ? <p className={`${LIST} p-4 text-base`}>{found ? 'No one matches that search' : 'Every saved finger is linked'}</p> : (
            <ul className={LIST}>{(allSaved || found ? saved : saved.slice(0, FEW)).map((q) => <SavedRow key={q.id} q={q} onDrop={() => setDropQ({ id: q.id, name: q.display_name })} />)}</ul>
          )}
          {saved.length > FEW && !allSaved && !found && <button type="button" onClick={() => setAllSaved(true)} className={`mt-2 ${btn('quiet', 'md')}`}>Show all {saved.length}</button>}
        </section>
      </div>
      {cancel.isError && <p role="alert" className="text-base text-[var(--danger)]">{serverMessage(cancel.error, "Couldn't cancel. Try again.")}</p>}
      {move.isError && <p role="alert" className="text-base text-[var(--danger)]">{serverMessage(move.error, "Couldn't move. Try again.")}</p>}
    </div>
  )
}

/** A finger the reader has saved, with what is still missing. */
function SavedRow({ q, onDrop }: { q: NonNullable<ReturnType<typeof useEnrollmentQueue>['data']>[number]; onDrop: () => void }) {
  const fingers = useRegistrationFingerprints()
  const create = useCreateAccount()
  const need = savedNeed(q)
  const request = fingers.data?.find((f) => f.state === 'ENROLLED' && f.fingerprint_id === q.fingerprint_id)?.registration_request_id
  return (
    <li className={`${LINE} flex-wrap pl-4`}>
      <Who stack name={q.display_name} id={q.fingerprint_id} />
      {need.action && request ? (
        <button type="button" disabled={create.isPending} aria-label={`${need.action} for ${q.display_name}`} onClick={() => create.mutate(request)} className="group flex min-h-11 shrink-0 items-center disabled:opacity-60">
          {/* The pill is shorter than the row, so a long list doesn't turn into one block of colour. */}
          <span className="flex h-8 items-center gap-2 rounded-full bg-foreground/10 px-3 text-base font-bold transition-colors group-hover:bg-foreground/20">{create.isPending ? <><Spinner />Making…</> : <><Plus size={16} weight="bold" aria-hidden="true" />Account</>}</span>
        </button>
      ) : <span className={tagCls('warn')}>{need.word}</span>}
      <RowMenu label={`More for ${q.display_name}`}>
        {(close) => <MenuItem danger onClick={() => { close(); onDrop() }}>Take off the list</MenuItem>}
      </RowMenu>
      {create.isError && <p role="alert" className="w-full text-base text-[var(--danger)]">{create.error.message}</p>}
    </li>
  )
}
