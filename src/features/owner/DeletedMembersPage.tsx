import { Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { QueryList } from '@/components/shared/QueryState'
import { shortDate } from '@/lib/short'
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
              <CompactRow
                key={m.user_id}
                avatar={<Avatar name={m.full_name ?? m.email} />}
                title={m.full_name ?? m.email ?? 'Member'}
                meta={[m.deleted_at ? `Deleted ${shortDate(m.deleted_at)}` : null, m.phone ?? m.email].filter(Boolean).join(' · ')}
                value={
                  <RowMenu label={`Actions for ${m.full_name ?? 'member'}`}>
                    {(close) => <MenuItem disabled={restore.isPending} onClick={() => { close(); restore.mutate(m.user_id) }}>Restore member</MenuItem>}
                  </RowMenu>
                }
              />
            ))}
          </ListCard>
          )
        }}
      </QueryList>
    </>
  )
}
