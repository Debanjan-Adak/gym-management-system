import { useEffect, useRef } from 'react'

/** THE PHONE'S BACK CLOSES WHAT IS ON TOP. Every open window, menu and picker is a layer here, newest last.
 *  While any is open there is ONE extra history entry (same address), however many layers: back uses it up, the top
 *  layer is asked to close, and the entry is put back if anything is still open (a nested window, or one that refused).
 *  The app must not notice that entry, so history is wrapped (installBackStack):
 *  - a link tapped inside a window replaces the entry instead of stacking the new page on it;
 *  - the app's own navigate(-1) steps over it;
 *  - a filter or tab written into the address while open is carried down to the page when the entry is used up. */

type Layer = { close: () => unknown }
const layers: Layer[] = []
/** A go() is on its way: history must not be touched until its popstate. */
let travelling = false
/** That go() is our own tidy-up: its popstate must not close a layer opened meanwhile. */
let releasing = false
let carried: { state: unknown; url: string } | null = null
let here = ''
let push: History['pushState']
let replace: History['replaceState']
let go: History['go']
let installed = false

const onEntry = () => !!(history.state as { overlay?: boolean } | null)?.overlay
const soon = () => setTimeout(settle)

function enter() {
  carried = null
  here = location.pathname
  push.call(history, { ...history.state, overlay: true }, '')
}

/** One extra entry exactly while something is open. */
function settle() {
  if (travelling) return
  if (layers.length) { if (!onEntry()) enter() }
  // Our own tidy-up: its pop carries the address down but closes nothing.
  else if (onEntry()) travel(-1, true)
}

function travel(delta: number, tidy = false) {
  travelling = true
  releasing = tidy
  if (!tidy) carried = null
  go.call(history, delta)
  setTimeout(() => { if (travelling) { travelling = false; releasing = false; settle() } }, 1000) // no history to go to: no popstate comes
}

function popped() {
  travelling = false
  const left = !onEntry() && location.pathname === here
  // Before the router reads the address: what changed on the entry also holds for the page under it.
  if (left && carried) replace.call(history, carried.state, '', carried.url)
  const back = left && !releasing
  carried = null
  releasing = false
  if (back) layers.at(-1)?.close()
  soon()
}
/** Call once, before the router is made: it must hear popstate first and see every change to history. */
export function installBackStack() {
  if (installed || typeof history === 'undefined') return
  installed = true
  push = history.pushState
  replace = history.replaceState
  go = history.go
  history.pushState = (state, unused, url) => {
    if (!onEntry()) return push.call(history, state, unused, url)
    carried = null
    replace.call(history, state, unused, url)
    soon() // a window that stays open over the new page gets its entry back
  }
  history.replaceState = (state, unused, url) => {
    if (!onEntry()) return replace.call(history, state, unused, url)
    const samePage = !url || new URL(url, location.href).pathname === location.pathname
    replace.call(history, samePage ? { ...(state as object), overlay: true } : state, unused, url)
    carried = samePage ? { state, url: location.href } : null
  }
  history.go = (delta = 0) => {
    if (delta >= 0) return go.call(history, delta)
    travel(onEntry() ? delta - 1 : delta) // the app's own back steps over our entry
  }
  history.back = () => history.go(-1)
  window.addEventListener('popstate', popped)
}

/** Adds a layer and returns the call that takes it off again (closed by X, scrim, Escape, drag or unmounted). */
export function openLayer(close: () => unknown) {
  installBackStack()
  const layer = { close }
  layers.push(layer)
  // At once, inside the tap that opened it: browsers skip entries added with no tap behind them.
  if (!travelling && !onEntry()) enter()
  return () => {
    const at = layers.indexOf(layer)
    if (at >= 0) layers.splice(at, 1)
    soon()
  }
}

/** A window, menu or picker that the phone's back closes. `close` may refuse (unsaved work) and simply stay open.
 *  On a PC the browser's Back is left alone. */
export function useBackLayer(open: boolean, close: () => unknown) {
  const latest = useRef(close)
  latest.current = close
  useEffect(() => {
    if (!open || window.matchMedia('(min-width: 1024px)').matches) return
    return openLayer(() => latest.current())
  }, [open])
}
