import { useSyncExternalStore } from 'react'

const WIDE = '(min-width: 1024px)'
/** True on a PC-sized screen (the lg breakpoint) right now. */
export const isWide = () => window.matchMedia(WIDE).matches
const watchWide = (on: () => void) => {
  const q = window.matchMedia(WIDE)
  q.addEventListener('change', on)
  return () => q.removeEventListener('change', on)
}

export const useWide = () => useSyncExternalStore(watchWide, isWide)
