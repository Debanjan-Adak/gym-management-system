// This device and its push subscription. One device belongs to one person: signing out takes it off.
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase/client'

// ponytail: untyped until database.types.ts is generated again with push_save, push_remove, push_state,
// push_tapped and push_choices. Then this is just `supabase`.
export const pushDb = supabase as unknown as SupabaseClient

// A key pasted from a wrapped line carries a line break, and the browser then refuses it.
const KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.replace(/\s/g, '')
/** Who turned alerts on here. */
const OWNER = 'push.user'

export type Status = 'not-ready' | 'unsupported' | 'install' | 'blocked' | 'off' | 'on'

export function phoneStatus(p: { key?: string; supported: boolean; ios: boolean; standalone: boolean; permission: string }): Exclude<Status, 'on'> {
  if (!p.key) return 'not-ready'
  // An iPhone offers push only to an app on the home screen (iOS 16.4 and later).
  if (p.ios && !p.standalone) return 'install'
  if (!p.supported) return 'unsupported'
  return p.permission === 'denied' ? 'blocked' : 'off'
}

export function thisPhone() {
  const ua = navigator.userAgent
  return {
    key: KEY,
    supported: 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
    ios: /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1),
    standalone: window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true,
    permission: 'Notification' in window ? Notification.permission : 'default',
  }
}

export const storedOwner = () => { try { return localStorage.getItem(OWNER) } catch { return null } }
const setOwner = (id: string | null) => {
  try { if (id) localStorage.setItem(OWNER, id); else localStorage.removeItem(OWNER) } catch { /* storage blocked */ }
}

export async function subscription() {
  if (!('serviceWorker' in navigator)) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager?.getSubscription()) ?? null
}

const within = <T,>(ms: number, p: Promise<T>) =>
  Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), ms))])

async function save(sub: PushSubscription) {
  const { error } = await pushDb.rpc('push_save', { p_subscription: sub.toJSON() })
  if (error) throw error
}

const subscribe = async () => {
  const reg = await within(10_000, navigator.serviceWorker.ready)
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: KEY })
}

/** Only ever from a tap on our own button: this is where the browser asks. */
export async function turnOn(userId: string) {
  if ((await Notification.requestPermission()) !== 'granted') return
  // A fresh subscription, so one made with an older key is never reused.
  await (await subscription())?.unsubscribe()
  const sub = await subscribe()
  await save(sub)
  setOwner(userId)
}

/** Takes this device off without asking the server: signed out elsewhere, or someone else is here. */
export async function dropHere() {
  setOwner(null)
  try { await (await subscription())?.unsubscribe() } catch { /* nothing to drop */ }
}

/** Stops alerts here and removes the saved row. The device is unhooked first, so it goes quiet even offline. */
export async function turnOff() {
  const sub = await subscription()
  await dropHere()
  if (!sub) return
  const { error } = await pushDb.rpc('push_remove', { p_endpoint: sub.endpoint })
  if (error) throw error
}

/** Before a sign out, while the session can still remove the row. Never holds the sign out up. */
export async function leaveThisPhone() {
  if (!storedOwner()) return
  try { await within(3000, turnOff()) } catch { /* the push service answers 410 later and the row is switched off */ }
}

/** Once a visit: saves the subscription again, as the browser may have changed it. */
export async function syncPhone(userId: string) {
  if (!KEY || storedOwner() !== userId || !('Notification' in window) || Notification.permission !== 'granted') return
  await save((await subscription()) ?? (await subscribe()))
}
