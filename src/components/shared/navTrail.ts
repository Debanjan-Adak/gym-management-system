import { useEffect } from 'react'
import { useLocation } from 'react-router'
import type { Tab } from './BottomTabs'
import { inPlace } from './SideNav'

/**
 * BACK RULE. Back goes to the page right before this one, inside the group (bottom tab) the person is in:
 *  1. Each tab keeps its own trail of the pages visited in it (sessionStorage, so a reload keeps it).
 *     Opening a tab's own page resets that trail; arriving from a page of another tab starts a fresh trail,
 *     so the trail never holds pages from an earlier, unrelated visit.
 *  2. Back goes to the previous entry of that trail.
 *  3. A page opened from a page of another tab (Home -> Leaderboard) goes back to that page.
 *     With no previous entry at all (opened from a link, or after a reload on a new tab): one level up the URL,
 *     or the tab's own page when the page is only one level deep.
 *  4. Back never leaves the app, and tab pages themselves have no Back.
 * Pages that finish a form (save, delete, create) navigate with { replace: true } so Back never returns to the finished form.
 * The Back button and the swipe gesture both use backTarget(), so they always agree.
 */

const KEY = 'markr.navTrail'
const MAX = 30
type Store = { last: string | null; /** The filters and tab of the last page (its ?query), so Back lands on the same view. */ search?: string; trails: Record<string, string[]>; from?: Record<string, string> }

let tabs: Tab[] = []
export const registerTabs = (t: Tab[]) => { tabs = t }

const read = (): Store => {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? '') as Store } catch { return { last: null, trails: {} } }
}
const write = (s: Store) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode: trail lives only until reload */ } }

/** The tab a page belongs to: the tab whose place holds it, else the last tab (More). */
const tabOf = (pathname: string): Tab | undefined =>
  tabs.find((t) => inPlace(pathname, t.to, t.also)) ?? tabs[tabs.length - 1]

const isTabRoot = (pathname: string) => tabs.some((t) => t.to === pathname)

const pathOf = (to: string) => to.split('?')[0]

function record(pathname: string, search = '') {
  const tab = tabOf(pathname)
  if (!tab) return
  const s = read()
  // The same page again (a tab inside it, a reload): only its view changed.
  if (s.last === pathname) return write({ ...s, search })
  // Returning to the page the last one was opened from (Back, or the browser's own). It is not a new crossing: remembering the
  // page just left would make Back bounce between the two for ever. The trail that led here is still good.
  const cameFrom = s.last ? s.from?.[s.last] : undefined
  if (cameFrom && pathOf(cameFrom) === pathname) {
    const old = s.trails[tab.to] ?? []
    const at = old.lastIndexOf(pathname)
    return write({ ...s, last: pathname, search, trails: { ...s.trails, [tab.to]: at >= 0 ? old.slice(0, at + 1) : [pathname] } })
  }
  const prevTab = s.last ? tabOf(s.last) : undefined
  let trail = s.trails[tab.to] ?? []
  if (isTabRoot(pathname) || !prevTab || prevTab.to !== tab.to) trail = [pathname]
  else {
    const at = trail.lastIndexOf(pathname)
    trail = at >= 0 ? trail.slice(0, at + 1) : [...trail, pathname].slice(-MAX)
  }
  // Opened from a page of another tab: remember it, so Back returns there instead of the tab this page is filed under.
  const crossed = !isTabRoot(pathname) && !!s.last && !!prevTab && prevTab.to !== tab.to
  const { [pathname]: _old, ...rest } = s.from ?? {}
  const from = crossed && s.last ? { ...rest, [pathname]: s.last + (s.search ?? '') } : rest
  write({ last: pathname, search, trails: { ...s.trails, [tab.to]: trail }, from })
}

/** Where Back goes from this page, or null when there is no Back (tab pages). */
export function backTarget(pathname: string): string | null {
  const tab = tabOf(pathname)
  if (!tab || isTabRoot(pathname)) return null
  const trail = read().trails[tab.to] ?? []
  const at = trail.lastIndexOf(pathname)
  if (at > 0) return trail[at - 1]
  const origin = read().from?.[pathname]
  if (origin && origin !== pathname) return origin
  const parts = pathname.split('/').filter(Boolean)
  return parts.length > 2 ? `/${parts.slice(0, -1).join('/')}` : tab.to
}

/** Records every page the person visits into its tab's trail. Mounted once per role layout (by BackButton). */
export function useNavTrail(t: Tab[]) {
  registerTabs(t)
  const { pathname, search } = useLocation()
  useEffect(() => { record(pathname, search) }, [pathname, search])
}
