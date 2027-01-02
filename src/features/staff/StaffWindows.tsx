import { lazy, Suspense } from 'react'
import { FormSkeleton } from '@/components/shared/Skeleton'
import { Window } from '@/components/shared/Window'
import { useTemplates } from './comms/templates'
import { InviteWindow } from './invite'
import { useMemberDirectory } from './members-api'
import { useWindows } from './windows'

const NewBillFlow = lazy(() => import('./NewBillFlow').then((m) => ({ default: m.NewBillFlow })))
const close = () => useWindows.setState({ asked: null })

/** Shows the window that openRegister or openNewBill asked for. Sits once in the owner's and the front desk's layout. */
export function StaffWindows({ owner = false }: { owner?: boolean }) {
  const asked = useWindows((s) => s.asked)
  useTemplates() // the gym's own wording is ready for the quick WhatsApp buttons, before Messages is ever opened
  if (asked?.is === 'register') return <InviteWindow kind={asked.kind ?? (owner ? undefined : 'MEMBER')} onClose={close} />
  if (asked?.is === 'bill') return <BillFor owner={owner} memberId={asked.memberId} />
  return null
}

/** Opened for one member, the window is named for what it does: renewing the plan they had, or selling a first one. */
function BillFor({ owner, memberId }: { owner: boolean; memberId?: string }) {
  const member = useMemberDirectory().data?.find((m) => m.user_id === memberId)
  return (
    <Window open onClose={close} title={!member ? 'New bill' : member.sub_plan ? 'Renew plan' : 'Sell a plan'} size="xl">
      <Suspense fallback={<FormSkeleton fields={4} title={false} />}><NewBillFlow owner={owner} onClose={close} memberId={memberId} /></Suspense>
    </Window>
  )
}
