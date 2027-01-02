import { useLayoutEffect, useRef } from 'react'

/** Nothing is held back longer than this: after it, what has loaded shows and the slow part keeps its own placeholder. */
const LONGEST_MS = 4000
const LOADING = '[aria-busy="true"]:not(button), .skeleton'

/** A page's cards arrive together. While any part of a page that just opened is still a placeholder, every card on it looks
 *  like one (see [data-waiting] in index.css); then they all show at once. Runs once per page: a later refresh changes the
 *  cards in place. It reads the page itself, so a page only has to draw its usual placeholders. Buttons and search stay usable. */
export function useArriveTogether(page: string) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    // Reached by a swipe, this page has already been seen beside the last one: nothing on it is hidden again.
    const seen = el?.dataset.seen !== undefined
    delete el?.dataset.seen
    if (!el || seen || !el.querySelector(LOADING)) return
    el.dataset.waiting = ''
    let shown = 0
    const show = () => {
      watch.disconnect()
      clearTimeout(cap)
      delete el.dataset.waiting
      el.dataset.arrived = ''
      shown = window.setTimeout(() => delete el.dataset.arrived, 400)
    }
    // Called before the next paint, so no frame shows half a page.
    const watch = new MutationObserver(() => { if (!el.querySelector(LOADING)) show() })
    watch.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-busy', 'class'] })
    const cap = window.setTimeout(show, LONGEST_MS)
    return () => {
      watch.disconnect()
      clearTimeout(cap)
      clearTimeout(shown)
      delete el.dataset.waiting
      delete el.dataset.arrived
    }
  }, [page])
  return ref
}
