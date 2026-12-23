import { useSyncExternalStore } from 'react'

const REDUCED = '(prefers-reduced-motion: reduce)'
const watch = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Whether the person asked their device for less motion; follows a change while the page is open. */
export const useReducedMotion = () => useSyncExternalStore(watch, () => window.matchMedia(REDUCED).matches)
