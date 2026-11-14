import { useEffect, useState } from 'react'

/** The current time, refreshed every `everyMs` (default one minute), for "in the gym for 1h 20m" style text. */
export function useNow(everyMs = 60_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(id)
  }, [everyMs])
  return now
}
