import { UsersFour } from '@phosphor-icons/react'
import { useState } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { actionError } from '../staff/staff-api'
import { useGroupActions, useGroups, useMemberDirectory } from '../staff/members-api'

const input = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-4 text-base transition-[border-color,background-color] duration-200 hover:bg-foreground/5 focus:border-foreground'
const outline = 'h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50'

/** Member groups (for example "Morning batch"). Add members to a group from the member's page. */
export default function GroupsPage() {
  const groups = useGroups()
  const directory = useMemberDirectory()
  const { create, rename, remove } = useGroupActions()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const sizes = new Map<string, number>()
  for (const m of directory.data ?? []) for (const g of m.group_ids) sizes.set(g, (sizes.get(g) ?? 0) + 1)
  const err = create.error ?? rename.error ?? remove.error

  return (
    <>
      <h1 className="mb-1 text-4xl font-black">Groups</h1>
      <p className="mb-4 text-sm text-muted-foreground">Put members in groups to send them messages together. Add a member to a group from their page.</p>

      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) create.mutate(name, { onSuccess: () => setName('') })
        }}
      >
        <input aria-label="New group name" placeholder="New group name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={input} />
        <button type="submit" disabled={!name.trim() || create.isPending} className={`${primaryBtn} shrink-0`}>Add</button>
      </form>
      {err && <p role="alert" className="mb-3 text-sm text-[var(--danger)]">{actionError(err, "That didn't work. The name may already be used.")}</p>}

      <QueryList query={groups} emptyTitle="No groups yet" emptyHint="Add one above, for example Morning batch.">
        {(rows) => (
          <ListCard>
            {rows.map((g) => (
              <ListItem
                key={g.id}
                avatar={<Avatar><UsersFour size={22} /></Avatar>}
                who={g.name}
                aside={<span className="font-dot text-2xl leading-none">{sizes.get(g.id) ?? 0}</span>}
                date={(sizes.get(g.id) ?? 0) === 1 ? '1 member' : `${sizes.get(g.id) ?? 0} members`}
              >
                {editing?.id === g.id ? (
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (editing.name.trim()) rename.mutate(editing, { onSuccess: () => setEditing(null) })
                    }}
                  >
                    <input aria-label="Group name" maxLength={60} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={input} />
                    <button type="submit" disabled={rename.isPending} className={outline}>Save</button>
                  </form>
                ) : confirm === g.id ? (
                  <div className="flex gap-2">
                    <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(g.id, { onSuccess: () => setConfirm(null) })} className="h-10 rounded-full bg-[var(--danger)] px-4 text-sm font-semibold text-black">Delete group</button>
                    <button type="button" onClick={() => setConfirm(null)} className={outline}>Keep</button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setEditing({ id: g.id, name: g.name })} className={outline}>Rename</button>
                    <button type="button" onClick={() => setConfirm(g.id)} className={outline}>Delete</button>
                  </div>
                )}
              </ListItem>
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
