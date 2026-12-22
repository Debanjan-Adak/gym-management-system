import { useEffect, useState } from 'react'

/** True while the page is being scrolled down, so a floating button can step aside and not cover what is being read.
 *  Scrolling up, or reaching the top, brings it back. */
export function useScrollAway() {
  const [away, setAway] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    const on = () => {
      const y = window.scrollY
      if (Math.abs(y - last) < 8) return
      setAway(y > last && y > 80)
      last = y
    }
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return away
}
