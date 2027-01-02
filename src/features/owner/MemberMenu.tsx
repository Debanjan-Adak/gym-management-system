import { useState } from 'react'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { Sheet } from '@/components/shared/Sheet'
import { TempPassword } from '../staff/TempPassword'
import { WelcomeCard } from '../staff/WelcomeCard'
import type { useMemberAdmin } from './MemberAdmin'

/** A member's "..." menu: the welcome card and a temporary password for all staff; block, delete and restore when `admin` is given (owner). */
export function MemberMenu({ memberId, name, admin }: { memberId: string; name?: string | null; admin?: ReturnType<typeof useMemberAdmin> }) {
  const [card, setCard] = useState(false)
  const [password, setPassword] = useState(false)
  const [blocking, setBlocking] = useState(false)
  const deleted = admin?.member.member_class === 'DELETED'
  const blocked = admin?.member.member_class === 'BLOCKED'
  return (
    <>
      <RowMenu label="Member actions">
        {(close) => (
          <>
            <MenuItem onClick={() => { close(); setCard(true) }}>Welcome card</MenuItem>
            <MenuItem onClick={() => { close(); setPassword(true) }}>Temporary password</MenuItem>
            {admin && (deleted ? (
              <MenuItem disabled={admin.restore.isPending} onClick={() => { close(); admin.restore.mutate(memberId) }}>Restore member</MenuItem>
            ) : (
              <>
                <MenuItem disabled={admin.block.isPending} onClick={() => { close(); if (blocked) admin.block.mutate({ id: memberId, blocked: false }); else setBlocking(true) }}>{blocked ? 'Unblock' : 'Block'}</MenuItem>
                <MenuItem danger onClick={() => { close(); admin.setStep(1) }}>Delete member</MenuItem>
              </>
            ))}
          </>
        )}
      </RowMenu>
      {admin && <ConfirmSheet open={blocking} danger title={`Block ${name ?? 'this member'}?`} body="They can’t log in or enter until you unblock them." confirmLabel="Block"
        onConfirm={() => { setBlocking(false); admin.block.mutate({ id: memberId, blocked: true }) }} onClose={() => setBlocking(false)} />}
      <TempPassword userId={memberId} name={name} asking={password} onAsking={setPassword} />
      <Sheet open={card} onClose={() => setCard(false)} title="Welcome card">
        <WelcomeCard memberId={memberId} />
      </Sheet>
    </>
  )
}
