import { useEffect, useState } from 'react'
import { calm, cssMs } from './motion'

/** Keeps something mounted while its exit plays. `exitToken` is the CSS duration token the exit animation uses
 *  (read from tokens.css, so the wait and the animation share one number). Under reduced motion it unmounts at once. */
export function usePresence(open: boolean, exitToken: string) {
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)
  useEffect(() => {
    if (open || !mounted) return
    const id = setTimeout(() => setMounted(false), calm() ? 0 : cssMs(exitToken))
    return () => clearTimeout(id)
  }, [open, mounted, exitToken])
  return { mounted, closing: mounted && !open }
}
