import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { UNSAFE_LocationContext as LocationContext, UNSAFE_RouteContext as RouteContext } from 'react-router'
import { loadPage, readyPage } from '@/app/tab-pages'
import { Block } from './Skeleton'

// The parts of the side-by-side swipe that are not gesture: the page the bar should already mark, and a neighbour page drawn
// at an address the router is not at.

let aim: string | null = null
const listeners = new Set<() => void>()
/** A swipe has decided on this page but is still gliding there: the bar marks it now. null: the bar follows the address. */
export const setAim = (to: string | null) => { if (aim !== to) { aim = to; listeners.forEach((f) => f()) } }
export const useAim = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f) } }, () => aim)

/** Draws the page of `path` as if the app were there: its address for useLocation and links, and no child window in its Outlet. */
export function PageAt({ path }: { path: string }) {
  const [Page, setPage] = useState(() => readyPage(path))
  useEffect(() => { if (!Page) void loadPage(path).then((p) => setPage(() => p), () => {}) }, [path, Page])
  const location = { pathname: path, search: '', hash: '', state: null, key: 'peek' }
  const match = { params: {}, pathname: path, pathnameBase: path, route: { id: 'peek', path } }
  return (
    <LocationContext.Provider value={{ location, navigationType: 'PUSH' as never }}>
      <RouteContext.Provider value={{ outlet: null, matches: [match], isDataRoute: false }}>
        {Page ? <Page /> : <Skeletons />}
      </RouteContext.Provider>
    </LocationContext.Provider>
  )
}

function Skeletons(): ReactNode {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="flex flex-col gap-4">
      <Block className="h-12 w-40 rounded-[var(--radius-md)]" />
      <Block className="h-32 rounded-[var(--radius-lg)]" i={1} />
      <Block className="h-48 rounded-[var(--radius-lg)]" i={2} />
    </div>
  )
}
