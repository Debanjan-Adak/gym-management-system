import { lazy, Suspense } from 'react'
import { FormSkeleton } from '@/components/shared/Skeleton'
import { Sheet } from '@/components/shared/Sheet'
import { InviteWindow } from './invite'
import { useWindows } from './windows'

const NewBillFlow = lazy(() => import('./NewBillFlow').then((m) => ({ default: m.NewBillFlow })))
const close = () => useWindows.setState({ asked: null })

/** Shows the window that openRegister or openNewBill asked for. Sits once in the owner's and the front desk's layout. */
export function StaffWindows({ owner = false }: { owner?: boolean }) {
  const asked = useWindows((s) => s.asked)
  if (asked?.is === 'register') return <InviteWindow kind={asked.kind ?? (owner ? undefined : 'MEMBER')} onClose={close} />
  if (asked?.is === 'bill') return (
    <Sheet open onClose={close} title="New bill" size="xl">
      <Suspense fallback={<FormSkeleton fields={4} title={false} />}><NewBillFlow owner={owner} onClose={close} memberId={asked.memberId} /></Suspense>
    </Sheet>
  )
  return null
}
