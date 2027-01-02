import { useState } from 'react'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { toast } from '@/lib/toast'
import { NoValue } from '@/components/shared/NoValue'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { QueryList } from '@/components/shared/QueryState'
import { btn } from '@/components/shared/styles'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { shortDate } from '@/lib/short'
import { actionError } from '../staff/staff-api'
import { useMemberDirectory, useRestoreMember, type DirectoryRow } from '../staff/members-api'
import { useWide } from './MemberPanel'
import { CELL, HEAD_ROW, TABLE_CARD } from './table-parts'

/** Members the owner deleted. They cannot log in; restore gives back the access they had. */
export default function DeletedMembersPage() {
  const directory = useMemberDirectory(true)

  return (
    <>
      <PageHead title="Deleted members" />
      <QueryList query={directory} emptyTitle="No deleted members">
        {(all) => <Deleted rows={all.filter((m) => m.member_class === 'DELETED')} />}
      </QueryList>
    </>
  )
}

function Deleted({ rows }: { rows: DirectoryRow[] }) {
  const restore = useRestoreMember()
  const wide = useWide()
  const paged = usePaged(rows)
  const name = (m: DirectoryRow) => m.full_name ?? m.email ?? 'Member'
  // Restoring gives back the login, so it is asked first.
  const [asking, setAsking] = useState<DirectoryRow | null>(null)
  const phone = (m: DirectoryRow) => m.phone?.replace('+91', '') ?? m.email
  return (
    <>
      {restore.isError && <p role="alert" className="mb-3 text-base text-[var(--danger)]">{actionError(restore.error, "Couldn't restore. Try again.")}</p>}
      <ConfirmSheet open={!!asking} title={`Restore ${asking ? name(asking) : ''}?`} body="They get back the access they had before." confirmLabel="Restore member" pending={restore.isPending}
        onConfirm={() => {
          const m = asking!
          restore.mutate(m.user_id, { onSuccess: () => toast({ tone: 'done', title: `${name(m)} restored` }) })
          setAsking(null)
        }}
        onClose={() => setAsking(null)} />
      {wide && rows.length > 0 ? (
        <div className={TABLE_CARD}>
          <Table className="border-spacing-y-0">
            <caption className="sr-only">Deleted members</caption>
            <TableHeader>
              <TableRow className={HEAD_ROW}><TableHead className="h-11">Member</TableHead><TableHead className="h-11">Phone or email</TableHead><TableHead className="h-11">Deleted</TableHead><TableHead className="h-11"><span className="sr-only">Actions</span></TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {paged.rows.map((m) => (
                <TableRow key={m.user_id}>
                  <TableCell className={CELL}><span className="flex min-w-0 items-center gap-3"><Avatar name={name(m)} /><span className="min-w-0 truncate font-bold">{name(m)}</span></span></TableCell>
                  <TableCell className={`${CELL} tabular-nums`}>{phone(m) ?? <NoValue />}</TableCell>
                  <TableCell className={`${CELL} tabular-nums`}>{m.deleted_at ? shortDate(m.deleted_at) : <NoValue />}</TableCell>
                  <TableCell className={`${CELL} text-right`}><button type="button" disabled={restore.isPending} onClick={() => setAsking(m)} className={btn('secondary', 'md')}>Restore</button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <RowGroup title="Deleted" count={rows.length} empty="No deleted members">
          {paged.rows.map((m) => (
            <Row
              key={m.user_id}
              avatar={<Avatar name={name(m)} />}
              title={name(m)}
              line={[m.deleted_at ? shortDate(m.deleted_at) : null, phone(m)].filter(Boolean).join(' · ')}
              menu={
                <RowMenu label={`Actions for ${name(m)}`}>
                  {(close) => <MenuItem disabled={restore.isPending} onClick={() => { close(); setAsking(m) }}>Restore member</MenuItem>}
                </RowMenu>
              }
            />
          ))}
        </RowGroup>
      )}
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </>
  )
}
