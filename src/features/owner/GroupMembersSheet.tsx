import { useState } from 'react'
import { Avatar, CompactRow } from '@/components/shared/ListCard'
import { SearchField } from '@/components/shared/SearchField'
import { Sheet } from '@/components/shared/Sheet'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { useGroupActions, useMemberDirectory } from '../staff/members-api'

const digits = (s: string) => s.replace(/\D/g, '')

/** Who is in one group: a searchable list of its members, each row opening the member's page, with a Remove button. */
export function GroupMembersSheet({ group, onClose }: { group: { id: string; name: string } | null; onClose: () => void }) {
  const directory = useMemberDirectory()
  const { drop } = useGroupActions()
  const [q, setQ] = useState('')
  const members = group ? (directory.data ?? []).filter((m) => m.group_ids.includes(group.id)) : []
  const term = q.trim().toLowerCase()
  const shown = term
    ? members.filter((m) => m.full_name.toLowerCase().includes(term) || (digits(term) !== '' && digits(m.phone ?? '').includes(digits(term))))
    : members
  const title = group ? `${group.name} (${members.length})` : 'Group'
  const close = () => { setQ(''); onClose() }

  return (
    <Sheet open={!!group} onClose={close} title={title}>
      {directory.isPending ? (
        <ListSkeleton rows={4} label="Loading members" />
      ) : directory.isError ? (
        <div role="alert" className="rounded-[var(--radius-lg)] border p-4">
          <p className="font-semibold">Couldn't load this</p>
          <button type="button" onClick={() => directory.refetch()} className="mt-3 inline-flex h-11 items-center rounded-full border px-4 text-base">Try again</button>
        </div>
      ) : members.length === 0 ? (
        <p className="rounded-[var(--radius-lg)] border border-dashed p-4 text-base">No one is in this group yet. Add members from their own page.</p>
      ) : (
        <div className="flex flex-col gap-3">
          <SearchField label="Search this group" placeholder="Search name or phone" value={q} onChange={setQ} />
          {drop.isError && <p role="alert" className="text-base text-[var(--danger)]">That didn't work. Try again.</p>}
          {shown.length === 0 ? (
            <p className="p-4 text-base text-muted-foreground">No one matches “{q.trim()}”</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {shown.map((m) => (
                <CompactRow
                  key={m.user_id}
                  avatar={<Avatar name={m.full_name} path={m.avatar_path} />}
                  title={m.full_name}
                  meta={m.phone || undefined}
                  to={`/owner/members/${m.user_id}`}
                  action={
                    <button
                      type="button"
                      disabled={drop.isPending}
                      onClick={() => drop.mutate({ groupId: group!.id, memberId: m.user_id })}
                      aria-label={`Remove ${m.full_name} from ${group!.name}`}
                      className="h-11 rounded-full border px-4 text-base font-medium hover:bg-foreground/10 disabled:opacity-50"
                    >
                      Remove
                    </button>
                  }
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </Sheet>
  )
}
