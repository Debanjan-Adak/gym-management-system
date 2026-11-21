import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatDate } from '@/lib/format'
import { actionError } from '../staff/staff-api'
import { useMemberDirectory, useRestoreMember } from '../staff/members-api'

/** Members the owner deleted. They cannot log in; restore gives back the access they had. */
export default function DeletedMembersPage() {
  const directory = useMemberDirectory(true)
  const restore = useRestoreMember()

  return (
    <>
      <h1 className="mb-1 text-4xl font-black">Deleted members</h1>
      <p className="mb-4 text-sm text-muted-foreground">Their history is kept. Restore to let them log in again.</p>
      {restore.isError && <p role="alert" className="mb-3 text-sm text-[var(--danger)]">{actionError(restore.error, "Couldn't restore. Try again.")}</p>}
      <QueryList query={directory} emptyTitle="No deleted members">
        {(all) => {
          const rows = all.filter((m) => m.member_class === 'DELETED')
          return (
          <ListCard empty={rows.length === 0 ? 'No deleted members' : undefined}>
            {rows.map((m) => (
              <ListItem
                key={m.user_id}
                avatar={<Avatar name={m.full_name ?? m.email} />}
                who={m.full_name ?? m.email ?? 'Member'}
                action="deleted on"
                target={m.deleted_at ? formatDate(m.deleted_at) : ''}
                date={m.phone ?? m.email}
              >
                <button
                  type="button"
                  disabled={restore.isPending}
                  onClick={() => restore.mutate(m.user_id)}
                  className="h-10 w-fit rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50"
                >
                  Restore
                </button>
              </ListItem>
            ))}
          </ListCard>
          )
        }}
      </QueryList>
    </>
  )
}
