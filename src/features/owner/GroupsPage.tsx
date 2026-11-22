import { useState } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { CompactRow, ListCard, ListRow } from '@/components/shared/ListCard'
import { AddAction, EmptyAdd } from '@/components/shared/ListToolbar'
import { OpensHere } from '@/components/shared/OpensHere'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { QueryList } from '@/components/shared/QueryState'
import { actionError } from '../staff/staff-api'
import { useGroupActions, useGroups, useMemberDirectory } from '../staff/members-api'

const input = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-4 text-base transition-[border-color,background-color] duration-200 hover:bg-foreground/5 focus:border-foreground'
const outline = 'h-12 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50'

/** Member groups (for example "Morning batch"). Add members to a group from the member's page. */
export default function GroupsPage() {
  const groups = useGroups()
  const directory = useMemberDirectory()
  const { create, rename, remove } = useGroupActions()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const [adding, setAdding] = useState(false)
  const sizes = new Map<string, number>()
  for (const m of directory.data ?? []) for (const g of m.group_ids) sizes.set(g, (sizes.get(g) ?? 0) + 1)
  const err = create.error ?? rename.error ?? remove.error

  return (
    <>
      <h1 className="mb-1 text-4xl font-black">Groups</h1>
      <p className="mb-4 text-sm text-muted-foreground">Group members to message them together. Add a member from their page.</p>

      {adding && (
        <OpensHere>
          <form
            className="mb-3 flex flex-wrap gap-2 rounded-[var(--radius-lg)] border bg-card p-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (name.trim()) create.mutate(name, { onSuccess: () => { setName(''); setAdding(false) } })
            }}
          >
            <input aria-label="New group name" placeholder="New group name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={`${input} basis-full`} />
            <button type="submit" disabled={!name.trim() || create.isPending} className={`${primaryBtn} shrink-0`}>Add</button>
            <button type="button" onClick={() => setAdding(false)} className={outline}>Cancel</button>
          </form>
        </OpensHere>
      )}
      {err && <p role="alert" className="mb-3 text-sm text-[var(--danger)]">{actionError(err, "That didn't work. The name may already be used.")}</p>}

      {groups.data?.length === 0 && !adding ? (
        <EmptyAdd label="New group" hint="For example Morning batch." onClick={() => setAdding(true)} />
      ) : (
      <QueryList query={groups} emptyTitle="No groups yet">
        {(rows) => (
          <ListCard title="All groups" actions={!adding && <AddAction label="New group" onClick={() => setAdding(true)} />}>
            {rows.map((g) => {
              const n = sizes.get(g.id) ?? 0
              if (editing?.id === g.id) {
                return (
                  <ListRow key={g.id}>
                    <OpensHere>
                      <form
                        className="flex flex-wrap gap-2"
                        onSubmit={(e) => {
                          e.preventDefault()
                          if (editing.name.trim()) rename.mutate(editing, { onSuccess: () => setEditing(null) })
                        }}
                      >
                        <input aria-label="Group name" maxLength={60} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={`${input} basis-full`} />
                        <button type="submit" disabled={rename.isPending} className={outline}>Save</button>
                        <button type="button" onClick={() => setEditing(null)} className={outline}>Cancel</button>
                      </form>
                    </OpensHere>
                  </ListRow>
                )
              }
              return (
                <CompactRow
                  key={g.id}
                  title={g.name}
                  meta={n === 1 ? '1 member' : `${n} members`}
                  value={
                    <RowMenu label={`Actions for ${g.name}`}>
                      {(close) => (
                        <>
                          <MenuItem onClick={() => { close(); setEditing({ id: g.id, name: g.name }) }}>Rename</MenuItem>
                          <MenuItem danger disabled={remove.isPending} onClick={() => { close(); if (window.confirm(`Delete the group ${g.name}?`)) remove.mutate(g.id) }}>Delete group</MenuItem>
                        </>
                      )}
                    </RowMenu>
                  }
                />
              )
            })}
          </ListCard>
        )}
      </QueryList>
      )}
    </>
  )
}
