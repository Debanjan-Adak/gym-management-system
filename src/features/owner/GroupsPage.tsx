import { useState } from 'react'
import { Plus, UsersThree } from '@phosphor-icons/react'
import { PageHead, RowGroup } from '@/components/kit'
import { Field, primaryBtn } from '@/components/shared/Field'
import { EmptyAdd } from '@/components/shared/ListToolbar'
import { useUnsaved, Window } from '@/components/shared/Window'
import { toast } from '@/lib/toast'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { QueryList } from '@/components/shared/QueryState'
import { GroupMembersSheet } from './GroupMembersSheet'
import { useWide } from './MemberPanel'
import { actionError } from '../staff/staff-api'
import { useGroupActions, useGroups, useMemberDirectory } from '../staff/members-api'

function Unsaved({ on }: { on: boolean }) { useUnsaved(on); return null }

/** Member groups (for example "Morning batch"). Open a group to add or remove members. */
export default function GroupsPage() {
  const groups = useGroups()
  const directory = useMemberDirectory()
  const { create, rename, remove } = useGroupActions()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const [adding, setAdding] = useState(false)
  const [dropG, setDropG] = useState<{ id: string; name: string } | null>(null)
  const [openG, setOpenG] = useState<{ id: string; name: string } | null>(null)
  const wide = useWide()
  // PC always shows one group beside the list: the chosen one, else the first. The name follows a rename.
  const shownG = wide ? (groups.data?.find((g) => g.id === openG?.id) ?? groups.data?.[0] ?? null) : openG
  const sizes = new Map<string, number>()
  for (const m of directory.data ?? []) for (const g of m.group_ids) sizes.set(g, (sizes.get(g) ?? 0) + 1)

  const form = (value: string, was: string, set: (v: string) => void, submit: () => void, label: string, pending: boolean, err: Error | null) => (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (value.trim()) submit() }}>
      <Unsaved on={value.trim() !== was} />
      <Field label="Group name" maxLength={60} value={value} onChange={(e) => set(e.target.value)} />
      {err && <p role="alert" className="text-base text-[var(--danger)]">{actionError(err, "That didn't work. The name may already be used.")}</p>}
      <button type="submit" disabled={!value.trim() || pending} className={primaryBtn}>{label}</button>
    </form>
  )

  return (
    <>
      <PageHead title="Groups" actions={[{ label: 'New group', Icon: Plus, onClick: () => setAdding(true) }]} />
      <ConfirmSheet open={!!dropG} title={`Delete the group ${dropG?.name ?? ''}?`} confirmLabel="Delete group" danger pending={remove.isPending} body="Its members stay in the gym." onConfirm={() => { if (dropG) remove.mutate(dropG.id, { onSuccess: () => toast({ tone: 'done', title: 'Group deleted' }) }); setDropG(null) }} onClose={() => setDropG(null)} />

      {!wide && <GroupMembersSheet group={openG} onClose={() => setOpenG(null)} />}

      <Window open={adding} onClose={() => { setName(''); create.reset(); setAdding(false) }} title="New group">
        {form(name, '', setName, () => create.mutate(name, { onSuccess: () => { setName(''); setAdding(false); toast({ tone: 'done', title: 'Group added' }) } }), 'Add group', create.isPending, create.error)}
      </Window>
      <Window open={!!editing} onClose={() => { rename.reset(); setEditing(null) }} title="Rename group">
        {editing && form(editing.name, groups.data?.find((g) => g.id === editing.id)?.name ?? '', (v) => setEditing({ ...editing, name: v }), () => rename.mutate(editing, { onSuccess: () => { setEditing(null); toast({ tone: 'done', title: 'Name saved' }) } }), 'Save name', rename.isPending, rename.error)}
      </Window>
      {remove.error && <p role="alert" className="mb-3 text-base text-[var(--danger)]">{actionError(remove.error, "That didn't work. Try again.")}</p>}

      {groups.data?.length === 0 ? (
        <EmptyAdd label="New group" onClick={() => setAdding(true)} />
      ) : (
        <div className="lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-4">
          <QueryList query={groups} emptyTitle="No groups yet">
            {(rows) => (
              <RowGroup title="All groups" count={rows.length}>
                {rows.map((g) => {
                  const n = sizes.get(g.id) ?? 0
                  const on = wide && shownG?.id === g.id
                  return (
                    <li key={g.id} className={`kit-tone-ink kit-card flex items-center rounded-[var(--radius-md)] pr-2 ${on ? 'ring-2 ring-inset ring-accent' : ''}`}>
                      <button type="button" aria-current={on || undefined} onClick={() => setOpenG({ id: g.id, name: g.name })} className="kit-row flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-3 rounded-[inherit] py-3 pl-4 pr-1 text-left">
                        <UsersThree size={28} weight="fill" className="shrink-0" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-base font-bold leading-6">{g.name}</span>
                          <span className="kit-note block truncate text-base leading-6">{n === 1 ? '1 member' : `${n} members`}</span>
                        </span>
                      </button>
                      <RowMenu label={`Actions for ${g.name}`}>
                        {(close) => (
                          <>
                            <MenuItem onClick={() => { close(); setEditing({ id: g.id, name: g.name }) }}>Rename</MenuItem>
                            <MenuItem danger disabled={remove.isPending} onClick={() => { close(); setDropG({ id: g.id, name: g.name }) }}>Delete group</MenuItem>
                          </>
                        )}
                      </RowMenu>
                    </li>
                  )
                })}
              </RowGroup>
            )}
          </QueryList>
          {wide && <GroupMembersSheet key={shownG?.id} group={shownG} onClose={() => setOpenG(null)} inline />}
        </div>
      )}
    </>
  )
}
