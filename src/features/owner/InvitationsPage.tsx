import { Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router'
import { PageHead } from '@/components/kit'
import { InviteList, InviteWindow } from '@/features/staff/invite'

/** The trainer's own page for inviting members. For the owner and the front desk invites live on Registrations, so old links go there. */
export default function InvitationsPage() {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const [adding, setAdding] = useState(params.get('add') === '1')
  if (!pathname.startsWith('/trainer')) return <Navigate to={`../registrations${params.get('type') === 'trainer' ? '?invite=trainer' : ''}`} relative="path" replace />
  return (
    <>
      <PageHead title="Invites" actions={[{ label: 'Register member', Icon: Plus, onClick: () => setAdding(true) }]} />
      {adding && <InviteWindow kind="MEMBER" onClose={() => setAdding(false)} />}
      <InviteList />
    </>
  )
}
