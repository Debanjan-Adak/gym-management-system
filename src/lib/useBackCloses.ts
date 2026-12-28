import { useEffect, useRef } from 'react'
import { openLayer } from './backStack'

/** For a full page or a mode that opens over another: the phone's own back button or swipe steps out of it instead of leaving
 *  the page behind. `onBack` leaves `on` true when it stays open (it went back a step, or asked about unsaved work).
 *  Shares the stack of backStack.ts with windows and menus, so they close one at a time, newest first. */
export function useBackCloses(on: boolean, onBack: () => unknown) {
  const latest = useRef(onBack)
  latest.current = onBack
  useEffect(() => {
    if (!on) return
    return openLayer(() => latest.current())
  }, [on])
}
