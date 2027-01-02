import { useEffect, useReducer } from 'react'
import { useBlocker } from 'react-router'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'

export function LeaveConfirm({ open, onLeave, onStay }: { open: boolean; onLeave: () => void; onStay: () => void }) {
  return <ConfirmSheet open={open} title="Leave without saving?" body="Your changes will be lost." confirmLabel="Leave" danger onConfirm={onLeave} onClose={onStay} />
}

/** Mounted only while something typed is not saved: going to another page (a link, the back arrow, the phone's back) asks first. */
export function LeaveGuard() {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname)
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    window.addEventListener('popstate', redraw)
    return () => window.removeEventListener('popstate', redraw)
  }, [])
  // After a Back the router first steps forward again. The window (which adds its own history entry) waits for that.
  const ask = blocker.state === 'proceeding' || (blocker.state === 'blocked' && window.location.pathname !== blocker.location.pathname)
  // Stays open while leaving: it goes with the page, so its history entry is not unwound under the new one.
  return <LeaveConfirm open={ask} onLeave={() => blocker.proceed?.()} onStay={() => blocker.reset?.()} />
}
