import { Check, Plus, UsersThree } from '@phosphor-icons/react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Avatar } from '@/components/shared/ListCard'
import { Field } from '@/components/shared/Field'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { toast } from '@/lib/toast'
import { useGroupMembership, useGroups, type DirectoryRow } from './members-api'

/** People ticked in a list. On a phone ticking is a mode, switched on by a pill, so a tap still opens a member otherwise. */
export function useSelection() {
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [selecting, setSelecting] = useState(false)
  return {
    picked, selecting,
    pick: (ids: string[], on: boolean) => setPicked((s) => { const n = new Set(s); for (const id of ids) if (on) n.add(id); else n.delete(id); return n }),
    toggle: () => { setSelecting((v) => !v); setPicked(new Set()) },
    clear: () => { setSelecting(false); setPicked(new Set()) },
  }
}

/** A person in a phone list while ticking is on: the whole row ticks. */
export function PickRow({ name, line, on, onChange }: { name: string; line: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <li className="kit-tone-ink kit-card rounded-[var(--radius-md)]">
      <button type="button" role="checkbox" aria-checked={on} onClick={() => onChange(!on)} className="kit-row flex min-h-[4.5rem] w-full items-center gap-3 rounded-[inherit] px-4 py-3 text-left">
        <Avatar name={name} />
        <span className="min-w-0 flex-1"><span className="block truncate text-base font-bold">{name}</span><span className="kit-note block truncate text-base">{line}</span></span>
        <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-full ${on ? 'bg-accent text-accent-foreground' : 'bg-foreground/15'}`}>{on && <Check size={20} weight="bold" className="kit-swap" />}</span>
      </button>
    </li>
  )
}

/** Stays in view while people are ticked: how many, and the one thing ticking is for. */
export function SelectionBar({ members, onClear, children, over }: { members: DirectoryRow[]; onClear: () => void; children?: ReactNode; /** Above a table: lies over the title row or the toolbar just above it, so the rows never move under the pointer. */ over?: 'title' | 'toolbar' }) {
  const [open, setOpen] = useState(false)
  if (members.length === 0) return null
  const bar = (
    <div role="group" aria-label="Selected members" className={`kit-tone-ink kit-card flex flex-wrap items-center gap-2 rounded-[var(--radius-lg)] pl-4 ${over ? `absolute -inset-x-2 min-h-12 pr-2 ${over === 'toolbar' ? 'bottom-4' : 'bottom-0'}` : 'sticky top-[calc(var(--title-h,0px)+4rem)] lg:top-[7.5rem] z-20 mb-4 p-2 pl-4'}`}>
      <p className="mr-auto text-base font-bold tabular-nums" aria-live="polite">{members.length} selected</p>
      <button type="button" onClick={onClear} className={btn('quiet', 'md')}>Clear</button>
      {children}
      <button type="button" onClick={() => setOpen(true)} className={btn('primary', 'md')}><UsersThree weight="fill" aria-hidden="true" />Add to group</button>
      {open && <AddToGroup members={members} onClose={() => setOpen(false)} onDone={() => { setOpen(false); onClear() }} />}
    </div>
  )
  // A line of no height that stays under the top bar: the bar stands on it.
  return over ? <div className="sticky top-[10.5rem] z-20 h-0">{bar}</div> : bar
}

/** Tap a group and everyone ticked is in it. People already there are left as they are. A new group can be made in the same step. */
function AddToGroup({ members, onClose, onDone }: { members: DirectoryRow[]; onClose: () => void; onDone: () => void }) {
  const groups = useGroups()
  const { addMany, removeMany } = useGroupMembership()
  const [name, setName] = useState('')
  const add = (group: { id?: string; name: string }) => {
    const ids = members.filter((m) => !group.id || !m.group_ids.includes(group.id)).map((m) => m.user_id)
    addMany.mutate({ groupId: group.id, name: group.name, memberIds: ids }, {
      onSuccess: (groupId) => {
        toast({ tone: 'done', title: `${ids.length} added to ${group.name}`, action: { label: 'Undo', run: () => removeMany.mutate({ groupId, memberIds: ids }) } })
        onDone()
      },
    })
  }
  const create = (e: FormEvent) => { e.preventDefault(); if (name.trim()) add({ name: name.trim() }) }
  const all = members.length
  return (
    <Sheet open onClose={onClose} title={`Add ${all} to a group`}>
      <div className="flex flex-col gap-6">
        {groups.isLoadingError && <p role="alert" className="text-base">Couldn’t load the groups. <button type="button" onClick={() => groups.refetch()} className="min-h-11 underline">Try again</button></p>}
        {!!groups.data?.length && (
          <ul aria-label="Groups" className="grid gap-2">
            {groups.data.map((g) => {
              const already = members.filter((m) => m.group_ids.includes(g.id)).length
              return (
                <li key={g.id}>
                  <button type="button" disabled={addMany.isPending || already === all} onClick={() => add(g)}
                    className="kit-press flex min-h-14 w-full items-center justify-between gap-4 rounded-[var(--radius-md)] bg-secondary px-4 text-left disabled:opacity-60">
                    <span className="min-w-0 truncate text-base font-bold">{g.name}</span>
                    <span className="shrink-0 text-base text-muted-foreground">{already === all ? 'Already in' : already > 0 ? `${already} already in` : ''}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <form onSubmit={create} className="flex flex-col gap-4">
          <Field label="New group" placeholder="Morning batch" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" disabled={!name.trim() || addMany.isPending} className={btn('primary', 'cta', 'w-full')}>
            {addMany.isPending ? <><Spinner />Adding…</> : <><Plus weight="bold" aria-hidden="true" />Make group and add</>}
          </button>
        </form>
        {addMany.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t add them. Try again.</p>}
      </div>
    </Sheet>
  )
}
