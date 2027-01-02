import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAuth } from '@/features/auth/AuthProvider'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { saidNotNow, sayNotNow, useOffer } from './offer'
import { dropHere, pushDb, storedOwner, syncPhone } from './push'
import { COMES, TURN_ON, type Area } from './texts'
import { usePush } from './usePush'

/** Pages where sessions are looked at: a good moment to offer reminders for them. */
const SESSION_PAGES = ['/member/trainer', '/trainer/schedule']

/** The app's side of phone alerts, once for every page: opens what was tapped, keeps this device with the person
 *  signed in on it, and offers alerts once. */
export function PushBridge() {
  const { loading, session } = useAuth()
  const userId = session?.user.id
  const navigate = useNavigate()
  const { pathname, search } = useLocation()

  // A tap on an alert while the app is open: the service worker names the page.
  useEffect(() => {
    const sw = navigator.serviceWorker
    if (!sw) return
    const open = (e: MessageEvent) => {
      const d = e.data as { type?: string; path?: unknown } | null
      if (d?.type === 'push-open' && typeof d.path === 'string' && /^\/[a-z]/.test(d.path)) navigate(d.path)
    }
    sw.addEventListener('message', open)
    return () => sw.removeEventListener('message', open)
  }, [navigate])

  // ?n= marks a tapped alert: counted, then taken off the address.
  useEffect(() => {
    if (!userId) return
    const q = new URLSearchParams(search)
    const id = q.get('n')
    if (!id) return
    void pushDb.rpc('push_tapped', { p_id: id }).then(() => {})
    q.delete('n')
    navigate({ search: q.toString() }, { replace: true })
  }, [userId, search, navigate])

  useEffect(() => {
    if (loading) return
    const owner = storedOwner()
    if (owner && owner !== userId) void dropHere()
    else if (userId) void syncPhone(userId).catch(() => { /* next visit */ })
  }, [loading, userId])

  const { asked, ask, done } = useOffer()
  useEffect(() => { if (SESSION_PAGES.includes(pathname)) ask() }, [pathname, ask])
  const wanted = asked && !!userId && !saidNotNow()
  const push = usePush(wanted)
  const [show, setShow] = useState(false)
  // A moment later, so it never lands on top of the window that is closing.
  const ready = wanted && push.state?.status === 'off'
  useEffect(() => {
    if (!ready) return setShow(false)
    const t = setTimeout(() => setShow(true), 800)
    return () => clearTimeout(t)
  }, [ready])
  const area = pathname.split('/')[1] as Area
  const notNow = () => { sayNotNow(); setShow(false); done() }

  return (
    <Sheet open={show && !!COMES[area]} onClose={notNow} title="Get notified?" footer={
      <>
        <button type="button" onClick={notNow} className={btn('secondary', 'lg')}>Not now</button>
        <button type="button" disabled={push.busy} aria-busy={push.busy} onClick={() => { void push.on().then(() => { sayNotNow(); setShow(false); done() }) }} className={btn('primary', 'lg')}>{TURN_ON}</button>
      </>
    }>
      <p className="text-base">{COMES[area]}</p>
    </Sheet>
  )
}
