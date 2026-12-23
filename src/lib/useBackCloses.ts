import { useEffect, useRef } from 'react'

/** For a full page that opens over another on a phone: the phone's own back button or swipe steps out of it instead of leaving
 *  the page behind. `onBack` returns true when it stays open (it went back a step, or asked about unsaved work). */
export function useBackCloses(on: boolean, onBack: () => boolean) {
  const latest = useRef(onBack)
  latest.current = onBack
  const live = useRef(false)
  useEffect(() => {
    if (!on) return
    live.current = true
    const here = location.href
    // One extra history entry for the open page. React's double run in development finds it already there.
    const enter = () => { if (!history.state?.overlay) history.pushState({ ...history.state, overlay: true }, '') }
    enter()
    const popped = () => { if (latest.current()) enter() }
    window.addEventListener('popstate', popped)
    return () => {
      live.current = false
      window.removeEventListener('popstate', popped)
      // Closed some other way: take the extra entry out again, unless the app has moved on.
      setTimeout(() => { if (!live.current && location.href === here && history.state?.overlay) history.back() })
    }
  }, [on])
}
