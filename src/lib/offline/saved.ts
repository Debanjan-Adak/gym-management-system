import { dehydrate, hydrate, type DehydratedState, type QueryClient, type QueryKey } from '@tanstack/react-query'
import { clear, createStore, del, get, keys, set } from 'idb-keyval'

// The last results, kept on the device so the app can be opened without internet. One entry per user, wiped on logout.

export const KEEP_MS = 7 * 86_400_000
/** A new build may expect other shapes, so it drops what an older one saved (vite.config.ts). */
const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev'

// Allow list: a query that is not named here is not saved. Never add health, progress, chat, AI, community (its pictures
// are signed links), registration links and applicants, staff pay, readers and fingerprints, or anything signed.
const MEMBER = ['subscriptions', 'payments', 'arrival-vote', 'notifications', 'profile', 'details', 'trainer', 'attendance', 'card', 'leaderboard', 'prs', 'exercises', 'workouts', 'appointments', 'complaints']
const ALLOWED: Record<string, true | string[]> = {
  auth: ['roles', 'temporary-password'],
  public: ['profile', 'plans', 'trainers', 'equipment', 'offers', 'trainer-results'],
  occupancy: true, 'gym-capacity': true, 'trainers-present': true, 'expected-arrivals': true, closures: true, 'exercise-catalogue': true,
  foods: ['all'],
  nutrition: ['day', 'range', 'recent'],
  yoga: ['weekend', 'votes', 'board', 'teacher'],
  billing: ['settings', 'service-plans', 'service-plan', 'member-invoices', 'all-invoices', 'invoice', 'dues', 'renewals'],
  trainer: ['inside', 'clients', 'workouts', 'appointments', 'closures'],
  staff: ['desk', 'financial-summary', 'recent-payments', 'payments-between', 'coming-today', 'refused-today', 'directory', 'last-visit', 'plans', 'trainers', 'member-trainers', 'subscriptions', 'freezes', 'payments', 'pt-fees', 'groups', 'plan-kinds', 'waiting'],
  owner: ['overview', 'directory', 'complaints', 'members', 'staff', 'registrations', 'equipment', 'equipment-detail', 'plans', 'plan', 'settings', 'public-profile', 'sessions', 'sessions-range', 'utilization', 'visit-stats', 'revenue-series', 'movement', 'trainer-stats', 'today', 'member-counts', 'member-classes', 'birthdays', 'member-sessions', 'member-recent', 'trainer-clients', 'finance-summary', 'finance-monthly', 'expense-list', 'payments-range', 'collection-by-method', 'daily-snapshot', 'attendance-daily', 'retention', 'admissions', 'memberships-range'],
}

export function mayBeSaved(key: QueryKey) {
  const [area, second, third] = key as string[]
  // ['member', userId, what, ...]
  if (area === 'member') return MEMBER.includes(third)
  const rule = Object.hasOwn(ALLOWED, area) ? ALLOWED[area] : undefined
  return rule === true || (!!rule && rule.includes(second))
}

export const recent = (at: number, now = Date.now()) => now - at < KEEP_MS

/** What goes to disk: allowed results with data, as plain successes (a failed refetch keeps its good data). */
export function toSave(client: QueryClient): DehydratedState['queries'] {
  return dehydrate(client, {
    shouldDehydrateMutation: () => false,
    shouldDehydrateQuery: (q) => q.state.data !== undefined && mayBeSaved(q.queryKey) && recent(q.state.dataUpdatedAt),
  }).queries.map(({ state, ...q }) => ({
    ...q,
    promise: undefined,
    state: { ...state, status: 'success', fetchStatus: 'idle', error: null, fetchFailureReason: null, fetchFailureCount: 0, fetchMeta: null },
  }))
}

type Saved = { build: string; queries: DehydratedState['queries'] }
const store = createStore('markr-saved', 'results')
let turn = 0
let stop: (() => void) | undefined

function halt() {
  turn++
  stop?.()
  stop = undefined
}

/** Puts this user's saved results into the cache, drops everyone else's, and saves from now on. */
export async function openSaved(client: QueryClient, userId: string) {
  halt()
  const mine = turn
  try {
    for (const k of await keys(store)) if (k !== userId) await del(k, store)
    const saved = await get<Saved>(userId, store)
    if (turn !== mine) return
    if (saved?.build === BUILD) hydrate(client, { mutations: [], queries: saved.queries.filter((q) => recent(q.state.dataUpdatedAt) && mayBeSaved(q.queryKey)) })
    else if (saved) await del(userId, store)
  } catch { /* storage blocked: nothing is kept */ }
  if (turn !== mine) return
  let timer: ReturnType<typeof setTimeout> | undefined
  const unsubscribe = client.getQueryCache().subscribe((e) => {
    if (timer || (e.type !== 'updated' && e.type !== 'removed')) return
    timer = setTimeout(() => {
      timer = undefined
      void set(userId, { build: BUILD, queries: toSave(client) } satisfies Saved, store).catch(() => {})
    }, 1000)
  })
  stop = () => {
    clearTimeout(timer)
    unsubscribe()
  }
}

/** Logout: nothing stays on the device. */
export async function wipeSaved() {
  halt()
  try { await clear(store) } catch { /* storage blocked */ }
}
